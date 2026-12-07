/**
 * Diviso Keeper: releases due scheduled payments on DivisoScheduler.
 *
 * Runs one pass and exits, or with WATCH_MINUTES keeps checking every INTERVAL_SECONDS and releases each payment
 * within seconds of its due time. It is an ERC-8004 agent: its wallet is the
 * agentWallet of the "Diviso Keeper" identity. It has NO special permissions: DivisoScheduler.execute(id) is
 * permissionless and can only pay a due payment to the schedule's own recipients.
 *
 * Env:
 *   KEEPER_PRIVATE_KEY        secret. Required unless DRY_RUN=1. Never printed.
 *   DIVISO_SCHEDULER_ADDRESS  the DivisoScheduler address.
 *   RPC_URL                   optional, default https://rpc-test.qday.info
 *   EXPECTED_CHAIN_ID         optional, default 44005 (use 440050 for a local fork test)
 *   DRY_RUN=1                 only report what is due; send nothing.
 *   MAX_EXECUTIONS            optional cap per run, default 25.
 *   WATCH_MINUTES             optional, 0-60, default 0 (one pass). Keep watching this long.
 *   INTERVAL_SECONDS          optional, 5-300, default 15. Time between checks while watching.
 */
import { appendFileSync } from "node:fs";
import { createPublicClient, createWalletClient, formatEther, http, type Address, type Hex, type PublicClient } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { codeMatches } from "./lib/code";
import { ARTIFACTS, DEFAULT_RPC, MULTICALL3, explorerTx, makeChain, requireAddress, scrub, sleep } from "./lib/util";

const S = ARTIFACTS.DivisoScheduler;
const abi = S.abi as never;
const env = process.env;
// MetaMask exports keys without the 0x prefix; accept both.
const rawSecret = env.KEEPER_PRIVATE_KEY?.trim();
const secret = rawSecret ? (rawSecret.startsWith("0x") ? rawSecret : `0x${rawSecret}`) : undefined;
const log = (msg: string) => console.log(scrub(msg, [secret]));
const summary: string[] = [];

function fail(msg: string): never {
  console.error(scrub(`✗ ${msg}`, [secret]));
  writeSummary(`**Keeper failed:** ${scrub(msg, [secret])}`);
  process.exit(1);
}

function writeSummary(extra?: string) {
  const file = env.GITHUB_STEP_SUMMARY;
  if (!file) return;
  appendFileSync(file, ["## Diviso Keeper run", ...summary, extra ?? "", ""].join("\n") + "\n");
}

async function dueIds(client: PublicClient, scheduler: Address, count: bigint, multicall: boolean): Promise<bigint[]> {
  const ids = Array.from({ length: Number(count) }, (_, i) => BigInt(i + 1));
  const due: bigint[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const flags = multicall
      ? await client.multicall({ multicallAddress: MULTICALL3, contracts: chunk.map((id) => ({ address: scheduler, abi, functionName: "isDue", args: [id] })), allowFailure: false })
      : await Promise.all(chunk.map((id) => client.readContract({ address: scheduler, abi, functionName: "isDue", args: [id] })));
    chunk.forEach((id, j) => flags[j] && due.push(id));
  }
  return due;
}

async function main() {
  const dryRun = env.DRY_RUN === "1" || env.DRY_RUN === "true";
  const rpc = env.RPC_URL?.trim() || DEFAULT_RPC;
  const expected = Number(env.EXPECTED_CHAIN_ID?.trim() || 44005);
  const max = Number(env.MAX_EXECUTIONS?.trim() || 25);
  let scheduler: Address;
  try {
    scheduler = requireAddress("DIVISO_SCHEDULER_ADDRESS", env.DIVISO_SCHEDULER_ADDRESS);
  } catch (e) {
    fail(`${(e as Error).message}. Set it as a repository variable (Settings → Secrets and variables → Actions → Variables).`);
  }
  if (!dryRun && !secret) fail("KEEPER_PRIVATE_KEY is not set. Add it as a repository secret, or run with DRY_RUN=1.");
  if (secret && !/^0x[0-9a-fA-F]{64}$/.test(secret)) fail("KEEPER_PRIVATE_KEY must be 64 hex characters (with or without 0x).");

  const chain = makeChain(expected, rpc);
  const client = createPublicClient({ chain, transport: http(rpc, { retryCount: 3, timeout: 20_000 }) }) as PublicClient;

  // 1. Right network?
  const chainId = await client.getChainId();
  if (chainId !== expected) fail(`RPC is on chain ${chainId}, expected ${expected}. Refusing to send anything.`);

  // 2. Is it really a DivisoScheduler? (never send to an unknown contract)
  const code = await client.getCode({ address: scheduler });
  if (!codeMatches(code, S.deployedBytecode, S.immutableReferences))
    fail(`No DivisoScheduler bytecode at ${scheduler} on chain ${chainId}. Check DIVISO_SCHEDULER_ADDRESS.`);

  const account = secret ? privateKeyToAccount(secret as Hex) : undefined;
  log(`Diviso Keeper · chain ${chainId} · scheduler ${scheduler}${account ? ` · wallet ${account.address}` : ""}${dryRun ? " · DRY RUN" : ""}`);
  summary.push(`Chain ${chainId} · scheduler \`${scheduler}\`${account ? ` · keeper \`${account.address}\`` : ""}${dryRun ? " · dry run" : ""}`, "");

  if (account) {
    const bal = await client.getBalance({ address: account.address });
    log(`Gas balance: ${formatEther(bal)} tQDAY`);
    if (bal < 10n ** 16n) log("⚠ Keeper gas balance is below 0.01 tQDAY. Top it up at faucet.qday.info.");
  }

  const watchMin = clampInt(env.WATCH_MINUTES, 0, 60, 0);
  const intervalS = clampInt(env.INTERVAL_SECONDS, 5, 300, 15);
  const multicall = (await client.getCode({ address: MULTICALL3 })) !== undefined;

  // Dry run: report once, send nothing.
  if (dryRun || !account) {
    const count = (await client.readContract({ address: scheduler, abi, functionName: "scheduleCount" })) as bigint;
    const due = await dueIds(client, scheduler, count, multicall);
    log(`${count} schedule(s), ${due.length} with a payment due.`);
    for (const id of due) log(`Due: schedule #${id}`);
    summary.push(due.length ? `Due (not sent, dry run): ${due.map((id) => `#${id}`).join(", ")}` : "Nothing due. ✓");
    writeSummary();
    return;
  }

  const wallet = createWalletClient({ account, chain, transport: http(rpc, { retryCount: 3, timeout: 20_000 }) });
  const failed = new Set<bigint>(); // a schedule that failed once is not retried in this run
  const rows: string[] = [];
  let sent = 0;

  // 3 + 4. Find what's due and release it. One payment per execute(); a schedule that missed several stays due,
  // so check again until nothing is left.
  async function pass(): Promise<bigint> {
    const count = (await client.readContract({ address: scheduler, abi, functionName: "scheduleCount" })) as bigint;
    let due = (await dueIds(client, scheduler, count, multicall)).filter((id) => !failed.has(id));
    while (due.length > 0 && sent < max) {
      for (const id of due) {
        if (sent >= max) break;
        try {
          const { request } = await client.simulateContract({ address: scheduler, abi, functionName: "execute", args: [id], account });
          const gasPrice = await client.getGasPrice();
          let hash: Hex | undefined;
          for (let attempt = 0; ; attempt++) {
            try {
              hash = await wallet.writeContract({ ...(request as object), account, chain, type: "legacy", gasPrice } as never);
              break;
            } catch (e) {
              if (attempt >= 2) throw e;
              await sleep(1500 * 2 ** attempt);
            }
          }
          const receipt = await client.waitForTransactionReceipt({ hash: hash!, timeout: 90_000, pollingInterval: 1_500 });
          if (receipt.status !== "success") throw new Error(`transaction ${hash} reverted`);
          const view = (await client.readContract({ address: scheduler, abi, functionName: "getSchedule", args: [id] })) as { paidCount: bigint; dueTimes: readonly bigint[] };
          log(`Executed schedule #${id}: tx ${hash} (block ${receipt.blockNumber}) · payment ${view.paidCount}/${view.dueTimes.length}`);
          rows.push(`| #${id} | ${view.paidCount}/${view.dueTimes.length} | [${hash!.slice(0, 10)}…](${explorerTx(chainId, hash!)}) | ${receipt.blockNumber} |`);
          sent++;
        } catch (e) {
          const msg = errMsg(e);
          // Someone else (the payer, a recipient) may have released it first: that's fine, not an error.
          if (/PaymentNotDue|ScheduleIsComplete|ScheduleIsCancelled/.test(msg)) log(`Schedule #${id}: no longer due (${msg}). Skipped.`);
          else {
            failed.add(id);
            log(`✗ Schedule #${id}: ${msg}`);
            rows.push(`| #${id} | failed | ${scrub(msg, [secret])} | |`);
          }
        }
      }
      due = (await dueIds(client, scheduler, count, multicall)).filter((id) => !failed.has(id));
    }
    return count;
  }

  const deadline = Date.now() + watchMin * 60_000;
  if (watchMin > 0) log(`Watching for ${watchMin} min, checking every ${intervalS} s.`);
  let passes = 0;
  let lastNote = "";
  for (;;) {
    try {
      const count = await pass();
      passes++;
      const note = `${count} schedule(s), next payment ${await nextDueNote(client, scheduler, count, multicall)}.`;
      if (note !== lastNote) log(note);
      lastNote = note;
    } catch (e) {
      // A network hiccup while watching is retried on the next check; in a single pass it fails the run.
      if (watchMin === 0) throw e;
      log(`⚠ Check failed (${errMsg(e)}); trying again in ${intervalS} s.`);
    }
    if (sent >= max || Date.now() + intervalS * 1000 > deadline) break;
    await sleep(intervalS * 1000);
  }

  log(`Done: ${passes} check(s), ${sent} payment(s) released, ${failed.size} error(s).`);
  if (rows.length) summary.push("| Schedule | Payment | Transaction | Block |", "|---|---|---|---|", ...rows);
  else summary.push(`Nothing due${watchMin ? ` in ${watchMin} min of watching` : ""}. ✓`);
  writeSummary();
  if (failed.size > 0) process.exit(1);
}

function clampInt(v: string | undefined, lo: number, hi: number, dflt: number): number {
  const n = Math.floor(Number(v?.trim() || dflt));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
}

function errMsg(e: unknown): string {
  const m = e instanceof Error ? (e as { shortMessage?: string }).shortMessage ?? e.message : String(e);
  return m.split("\n")[0];
}

/** "due now", "at 2026-12-07 14:30:00 UTC", or "none scheduled" (soonest unpaid payment of any open schedule). */
async function nextDueNote(client: PublicClient, scheduler: Address, count: bigint, multicall: boolean): Promise<string> {
  const ids = Array.from({ length: Number(count) }, (_, i) => BigInt(i + 1));
  if (ids.length === 0) return "none scheduled";
  const times = (multicall
    ? await client.multicall({ multicallAddress: MULTICALL3, contracts: ids.map((id) => ({ address: scheduler, abi, functionName: "nextDueTime", args: [id] })), allowFailure: false })
    : await Promise.all(ids.map((id) => client.readContract({ address: scheduler, abi, functionName: "nextDueTime", args: [id] })))) as bigint[];
  const open = times.filter((t) => t > 0n);
  if (open.length === 0) return "none scheduled";
  const soonest = open.reduce((a, b) => (b < a ? b : a));
  const at = new Date(Number(soonest) * 1000).toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");
  return soonest * 1000n <= BigInt(Date.now()) ? `due since ${at}` : `at ${at}`;
}

main().catch((e) => fail(errMsg(e)));
