/**
 * Read-only proof checker. For each transaction hash: is it on the expected chain, did it succeed, who sent it,
 * which contract it called, and which Diviso / ERC-8004 events it emitted (decoded). For contract creations it
 * also checks that the deployed runtime code matches this repo's compiled artifact (immutables masked).
 * No key needed, nothing is sent.
 *
 *   bun verify-txs.ts 0xabc… 0xdef…          (or HASHES="0xabc…,0xdef…")
 *   RPC_URL / EXPECTED_CHAIN_ID as for the keeper.
 */
import { appendFileSync } from "node:fs";
import { createPublicClient, decodeEventLog, http, isHash, parseAbi, type Abi, type Hex, type Log } from "viem";
import { codeMatches } from "./lib/code";
import { ARTIFACTS, DEFAULT_RPC, explorerTx, makeChain } from "./lib/util";

const erc20 = parseAbi([
  "event Transfer(address indexed from, address indexed to, uint256 value)",
  "event Approval(address indexed owner, address indexed spender, uint256 value)",
]);
const ABIS: [string, Abi][] = [
  ...Object.entries(ARTIFACTS).map(([n, a]) => [n, a.abi as Abi] as [string, Abi]),
  ["ERC20", erc20],
];

function decode(log: Log): string {
  // Several contracts share event signatures (Initialized, Upgraded, OwnershipTransferred...). Only name the contract
  // when exactly one ABI has the event; otherwise label it by the address that emitted it.
  const hits: { name: string; event: string; args: string }[] = [];
  for (const [name, abi] of ABIS) {
    try {
      const ev = decodeEventLog({ abi, data: log.data, topics: log.topics });
      const args = JSON.stringify(ev.args, (_k, v) => (typeof v === "bigint" ? v.toString() : v));
      hits.push({ name, event: ev.eventName ?? "?", args });
    } catch {
      /* not this ABI */
    }
  }
  if (hits.length === 0) return `unknown event ${log.topics[0]?.slice(0, 10)}… at ${log.address}`;
  const owners = [...new Set(hits.map((h) => h.name))];
  const who = owners.length === 1 ? owners[0] : `[${log.address}]`;
  return `${who}.${hits[0].event} ${hits[0].args}`;
}

async function main() {
  const rpc = process.env.RPC_URL?.trim() || DEFAULT_RPC;
  const expected = Number(process.env.EXPECTED_CHAIN_ID?.trim() || 44005);
  const hashes = [...process.argv.slice(2), ...(process.env.HASHES ?? "").split(/[\s,]+/)].map((h) => h.trim()).filter(Boolean);
  if (hashes.length === 0) {
    console.error("Give at least one transaction hash (arguments or HASHES env).");
    process.exit(2);
  }
  const client = createPublicClient({ chain: makeChain(expected, rpc), transport: http(rpc, { retryCount: 3, timeout: 20_000 }) });
  const chainId = await client.getChainId();
  const out: string[] = [`# Diviso proof check`, ``, `RPC chain id: **${chainId}** (expected ${expected})`, ``];
  let bad = chainId !== expected;

  for (const h of hashes) {
    out.push(`## ${h}`);
    if (!isHash(h)) {
      out.push("✗ not a transaction hash", "");
      bad = true;
      continue;
    }
    try {
      const [tx, r] = await Promise.all([client.getTransaction({ hash: h as Hex }), client.getTransactionReceipt({ hash: h as Hex })]);
      const block = await client.getBlock({ blockNumber: r.blockNumber });
      out.push(
        `- status: ${r.status === "success" ? "✓ success" : "✗ reverted"}`,
        `- chain id in tx: ${tx.chainId ?? "(legacy, pre-EIP-155?)"} · type: ${tx.type}`,
        `- block: ${r.blockNumber} · time: ${new Date(Number(block.timestamp) * 1000).toISOString()}`,
        `- from: ${r.from}`,
        `- to: ${r.to ?? "(contract creation)"}`,
        `- gas used: ${r.gasUsed}`,
        `- explorer: ${explorerTx(chainId, h)}`,
      );
      if (r.status !== "success") bad = true;
      if (tx.chainId !== undefined && tx.chainId !== expected) bad = true;
      if (r.contractAddress) {
        const code = await client.getCode({ address: r.contractAddress });
        const match = Object.entries(ARTIFACTS).find(([, a]) => codeMatches(code, a.deployedBytecode, a.immutableReferences));
        out.push(`- created: ${r.contractAddress} → ${match ? `✓ runtime code matches ${match[0]} (${match[1].compiler})` : "✗ matches no artifact in this repo"}`);
        if (!match) bad = true;
      }
      if (r.logs.length) {
        out.push(`- events (${r.logs.length}):`);
        for (const l of r.logs) out.push(`  - ${decode(l)}`);
      }
    } catch (e) {
      out.push(`✗ ${(e as { shortMessage?: string }).shortMessage ?? (e as Error).message}`);
      bad = true;
    }
    out.push("");
  }
  const text = out.join("\n");
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + "\n");
  process.exit(bad ? 1 : 0);
}

main();
