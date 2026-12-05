#!/usr/bin/env node
/**
 * End-to-end run of the real app against a LOCAL Anvil fork of Aevum testnet (chain id 440050, Shanghai).
 * Nothing here touches the real testnet: every transaction goes to the local fork.
 *
 * Prereqs (see docs/TESTING.md):
 *   anvil --fork-url https://rpc-test.qday.info --chain-id 440050 --port 8555 --hardfork shanghai
 *   the payer (anvil account 0) holds fork tUSD8 (`node e2e/fund.mjs`)
 *
 * Flow: deploy all contracts from /deploy → keeper registers its ERC-8004 identity on /agent → pay now with
 * permit → pay now with approve → schedule → time travel → keeper.ts releases the payment → payer rates the
 * keeper → "Pay now" for a catch-up payment → cancel a schedule → recipient finds received payments.
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const here = dirname(fileURLToPath(import.meta.url));
const app = join(here, "..");
const root = join(app, "..");
const out = join(here, "out");
mkdirSync(out, { recursive: true });

const RPC = process.env.E2E_RPC ?? "http://127.0.0.1:8555";
const CHAIN_ID = 440050;
const PORT = 4173;
const SITE = `http://127.0.0.1:${PORT}`;
const TOKEN = "0x456569838f1d43009A91ebA4263147Afd7233483";
// Anvil's public, well-known development accounts (unlocked on the local node). Not real keys of anyone.
const PAYER = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const KEEPER = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const RECIPIENT = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC";
const KEEPER_DEV_KEY = "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d"; // anvil account 1
const OTHERS = ["0x00000000000000000000000000000000d1015001", "0x00000000000000000000000000000000d1015002"]; // fresh, codeless

const results = { steps: [], txs: [], signed: [], consoleErrors: [] };
const step = (name, data = {}) => {
  console.log(`✓ ${name}`, Object.keys(data).length ? JSON.stringify(data) : "");
  results.steps.push({ name, ...data });
};

async function rpc(method, params = []) {
  const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const j = await r.json();
  if (j.error) throw new Error(`${method}: ${j.error.message}`);
  return j.result;
}

function build(env) {
  try {
    execFileSync("pnpm", ["build"], { cwd: app, stdio: "pipe", env: { ...process.env, ...env } });
  } catch (e) {
    throw new Error("build failed:\n" + e.stdout + e.stderr);
  }
}

let server;
let lastPage;
async function serve() {
  if (server) server.kill();
  server = spawn("pnpm", ["exec", "vite", "preview", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { cwd: app, stdio: "ignore" });
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(SITE)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("preview server didn't start");
}

const baseEnv = { VITE_CHAIN_ID: String(CHAIN_ID), VITE_RPC_URL: RPC, VITE_TOKEN_ADDRESS: TOKEN, VITE_SITE_URL: SITE };
const envFrom = (text) => Object.fromEntries(text.trim().split("\n").map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));

async function wallet(browser, account) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript({ content: `window.__E2E__ = ${JSON.stringify({ account, rpc: RPC, chainId: CHAIN_ID })};` });
  await ctx.addInitScript({ path: join(here, "wallet.js") });
  const page = await ctx.newPage();
  lastPage = page;
  page.on("console", (m) => m.type() === "error" && results.consoleErrors.push(`[${account.slice(0, 6)}] ${m.text()}`));
  page.on("pageerror", (e) => results.consoleErrors.push(`[${account.slice(0, 6)}] pageerror: ${e.message}`));
  return { ctx, page };
}

async function connect(page) {
  const btn = page.getByRole("button", { name: /connect wallet/i }).first();
  if (!(await btn.isVisible().catch(() => false))) return;
  await btn.click();
  await page.getByText(/E2E Wallet|Browser Wallet|Injected/).first().click();
  await page.getByRole("button", { name: /connect wallet/i }).first().waitFor({ state: "detached", timeout: 15_000 }).catch(() => {});
}

async function collectTxs(page) {
  const txs = await page.evaluate(() => window.__txs.splice(0));
  const signed = await page.evaluate(() => window.__signed.splice(0));
  results.txs.push(...txs);
  results.signed.push(...signed);
  return txs;
}

const shot = async (page, name) => {
  // A full-page capture of a scrolled page paints the sticky header mid-page; capture from the top.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);
  await page.screenshot({ path: join(out, `${name}.png`), fullPage: true });
};
const card = (page, title) => page.locator(".card", { has: page.getByRole("heading", { name: title }) });

async function fillSplit(page, { name, amount, rows }) {
  await page.getByLabel("Name").fill(name);
  await page.getByPlaceholder("1000").fill(amount);
  for (let i = 0; i < rows.length; i++) {
    if ((await page.getByLabel(`Recipient ${i + 1} address`).count()) === 0) await page.getByRole("button", { name: "+ Add recipient" }).click();
    await page.getByLabel(`Recipient ${i + 1} address`).fill(rows[i][0]);
    await page.getByLabel(`Recipient ${i + 1} share in percent`).fill(rows[i][1]);
  }
  // remove extra default rows (Review also ignores fully blank rows; this keeps the review table exact)
  while ((await page.getByLabel(`Recipient ${rows.length + 1} address`).count()) > 0)
    await page.getByRole("button", { name: `Remove recipient ${rows.length + 1}` }).click();
}

async function main() {
  const chainId = parseInt(await rpc("eth_chainId"), 16);
  if (chainId !== CHAIN_ID) throw new Error(`expected the local fork (${CHAIN_ID}) at ${RPC}, got ${chainId}`);
  const head = await rpc("eth_getBlockByNumber", ["latest", false]);
  const drift = parseInt(head.timestamp, 16) - Math.floor(Date.now() / 1000);
  if (Math.abs(drift) > 300) throw new Error(`the fork's clock is ${drift}s off (an earlier run time-travelled). Restart anvil and run e2e/fund.mjs again.`);
  const browser = await chromium.launch();

  // ---------------------------------------------------------------- 1. deploy from /deploy (network-only config)
  build(baseEnv);
  await serve();
  const payer = await wallet(browser, PAYER);
  let p = payer.page;
  await p.goto(SITE + "/");
  await shot(p, "01-landing");
  await p.goto(SITE + "/deploy");
  await connect(p);
  for (const [title, name] of [
    ["1 · DivisoDistributor", "DivisoDistributor"],
    ["2 · DivisoScheduler", "DivisoScheduler"],
    ["3 · ERC-8004 registries", "ERC8004RegistryDeployer"],
  ]) {
    const c = card(p, title);
    await c.getByText(/gas × /).waitFor({ timeout: 30_000 }); // gas estimate shown before signing
    if (title.startsWith("1")) await shot(p, "02-deploy-before-sign");
    await c.getByRole("checkbox").check();
    await c.getByRole("button", { name: `Deploy ${name}` }).click();
    await card(p, title).getByText("Deployed & verified").waitFor({ timeout: 60_000 });
    step(`deployed ${name} from /deploy`);
  }
  const lines = await p.getByTestId("env-lines").innerText();
  if (!/VITE_ERC8004_REPUTATION=0x/.test(lines)) throw new Error("env lines incomplete:\n" + lines);
  await shot(p, "03-deploy-verified");
  const deployTxs = await collectTxs(p);
  step("deploy transactions were legacy", { types: deployTxs.map((t) => t.type), gasPrice: deployTxs.map((t) => t.gasPrice) });
  if (deployTxs.length !== 3 || deployTxs.some((t) => t.type !== "0x0" || !t.gasPrice || t.to)) throw new Error("deploy txs not legacy creations");
  writeFileSync(join(out, "env-lines.txt"), lines + "\n");
  const env1 = { ...baseEnv, ...envFrom(lines), VITE_KEEPER_ADDRESS: KEEPER };
  await payer.ctx.close();

  // ---------------------------------------------------------------- 2. keeper registers on /agent
  build(env1);
  await serve();
  const keeper = await wallet(browser, KEEPER);
  await keeper.page.goto(SITE + "/agent");
  await connect(keeper.page);
  await keeper.page.getByText("reachable", { exact: true }).waitFor();
  await keeper.page.getByRole("button", { name: "Register agent" }).click();
  const idLine = (await keeper.page.getByTestId("agent-env-line").innerText({ timeout: 30_000 })).trim();
  step("keeper registered as ERC-8004 agent", { line: idLine });
  await shot(keeper.page, "04-agent-registered");
  await collectTxs(keeper.page);
  await keeper.ctx.close();
  const env2 = { ...env1, ...envFrom(idLine) };
  writeFileSync(join(out, "env-final.txt"), Object.entries(env2).map(([k, v]) => `${k}=${v}`).join("\n") + "\n");

  // ---------------------------------------------------------------- 3. pay now (permit) and (approve)
  build(env2);
  await serve();
  const payer2 = await wallet(browser, PAYER);
  p = payer2.page;
  await p.goto(SITE + "/create");
  await connect(p);
  await fillSplit(p, { name: "E2E payroll (permit)", amount: "100", rows: [[OTHERS[0], "50"], [OTHERS[1], "30"], [RECIPIENT, "20"]] });
  await p.getByRole("button", { name: "Review" }).click();
  await p.getByRole("heading", { name: "Review" }).waitFor();
  await p.getByLabel(/I checked every address/).check();
  await shot(p, "05-pay-review");
  await p.getByRole("button", { name: "Pay 100 tUSD8" }).click();
  await p.waitForURL(/\/d\/\d+/, { timeout: 60_000 });
  await p.getByText("Paid to 3 recipients").waitFor();
  await shot(p, "06-receipt");
  let txs = await collectTxs(p);
  const permitOk = results.signed.some((s) => s.primaryType === "Permit" && s.message.value === "100000000");
  step("paid 3 recipients with permit (1 signature + 1 tx)", { url: p.url(), txs: txs.length, permitSigned: permitOk });
  if (txs.length !== 1 || !permitOk) throw new Error("permit flow should be exactly one tx after one exact-amount signature");

  await p.goto(SITE + "/create");
  await fillSplit(p, { name: "E2E bills (approve)", amount: "33.333333", rows: [[OTHERS[0], "33.33"], [OTHERS[1], "33.33"], [RECIPIENT, "33.34"]] });
  await p.getByRole("button", { name: "Review" }).click();
  await p.getByText("Approve + pay").click();
  await p.getByLabel(/I checked every address/).check();
  await p.getByRole("button", { name: /^Pay 33.333333 tUSD8$/ }).click();
  await p.waitForURL(/\/d\/\d+/, { timeout: 60_000 });
  txs = await collectTxs(p);
  step("paid with exact approve + distribute", { url: p.url(), txs: txs.length });
  if (txs.length !== 2) throw new Error("approve flow should be two txs");

  // ---------------------------------------------------------------- 4. schedule, time travel, keeper.ts executes
  await p.goto(SITE + "/create?mode=schedule");
  await fillSplit(p, { name: "E2E weekly", amount: "10", rows: [[OTHERS[0], "60"], [RECIPIENT, "40"]] });
  await p.getByLabel("Repeat").selectOption("weekly");
  await p.getByLabel("Number of payments").fill("2");
  await p.getByRole("button", { name: "Review" }).click();
  await p.getByLabel(/I checked every address/).check();
  await shot(p, "07-schedule-review");
  await p.getByRole("button", { name: /Deposit 20 tUSD8 and schedule/ }).click();
  await p.waitForURL(/\/s\/\d+/, { timeout: 60_000 });
  const scheduleUrl = p.url();
  await collectTxs(p);
  step("schedule created (2 weekly payments, 20 tUSD8 deposit)", { url: scheduleUrl });

  await rpc("evm_increaseTime", [20 * 60]);
  await rpc("evm_mine");
  let keeperOut;
  try {
    keeperOut = execFileSync("bun", ["keeper.ts"], {
    cwd: join(root, "scripts"),
    env: { ...process.env, RPC_URL: RPC, EXPECTED_CHAIN_ID: String(CHAIN_ID), DIVISO_SCHEDULER_ADDRESS: env2.VITE_DIVISO_SCHEDULER_ADDRESS, KEEPER_PRIVATE_KEY: KEEPER_DEV_KEY },
      encoding: "utf8",
      stdio: "pipe",
    });
  } catch (e) {
    throw new Error(`keeper.ts failed:\n${e.stdout}${e.stderr}`);
  }
  writeFileSync(join(out, "keeper.log"), keeperOut);
  if (!/Executed schedule #1: tx 0x[0-9a-f]{64}/.test(keeperOut)) throw new Error("keeper didn't execute:\n" + keeperOut);
  if (keeperOut.includes(KEEPER_DEV_KEY.slice(2))) throw new Error("keeper printed its key");
  step("keeper.ts released payment 1", { log: keeperOut.trim().split("\n").filter((l) => l.startsWith("Executed")) });

  // ---------------------------------------------------------------- 5. payer rates the keeper (ERC-8004 reputation)
  await p.goto(scheduleUrl);
  await p.getByText(/ERC-8004 agent #\d+/).first().waitFor({ timeout: 30_000 });
  await p.getByRole("heading", { name: "Rate the Diviso Keeper" }).waitFor();
  await shot(p, "08-schedule-executed-by-keeper");
  await p.getByRole("radio", { name: "5 stars" }).click();
  await p.getByRole("button", { name: "Submit 5/5" }).click();
  await p.getByText(/Thanks, rating recorded/).waitFor({ timeout: 30_000 });
  step("payer rated the keeper 5/5 via giveFeedback");

  // ---------------------------------------------------------------- 6. anyone can release: "Pay now" on a due payment
  await rpc("evm_increaseTime", [7 * 24 * 3600]);
  await rpc("evm_mine");
  await p.reload();
  await p.getByRole("button", { name: "Pay now" }).click();
  await p.getByText("Completed").first().waitFor({ timeout: 30_000 });
  await shot(p, "09-schedule-completed");
  step("payer released payment 2 with Pay now; schedule completed");

  // ---------------------------------------------------------------- 7. cancel a schedule (refund)
  await p.goto(SITE + "/create?mode=schedule");
  await fillSplit(p, { name: "E2E to cancel", amount: "5", rows: [[OTHERS[1], "100"]] });
  await p.getByLabel("Repeat").selectOption("once");
  // the fork is 7 days ahead of the browser clock now: pick a start 1 h after CHAIN time
  const chainNow = parseInt((await rpc("eth_getBlockByNumber", ["latest", false])).timestamp, 16);
  const local = await p.evaluate((t) => {
    const d = new Date(t * 1000);
    const z = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`;
  }, chainNow + 3600);
  await p.getByLabel("First payment").fill(local);
  await p.getByRole("button", { name: "Review" }).click();
  await p.getByLabel(/I checked every address/).check();
  await p.getByRole("button", { name: /Deposit 5 tUSD8 and schedule/ }).click();
  await p.waitForURL(/\/s\/\d+/, { timeout: 60_000 });
  await p.getByRole("button", { name: "Cancel schedule…" }).click();
  await p.getByRole("button", { name: "Yes, cancel and refund" }).click();
  await p.getByText("Cancelled").first().waitFor({ timeout: 30_000 });
  step("cancelled a schedule; deposit refunded", { url: p.url() });
  await collectTxs(p);

  await p.goto(SITE + "/agent");
  await p.getByText("5.00").waitFor({ timeout: 30_000 });
  await shot(p, "10-agent-reputation");
  step("agent page shows reputation 5.00 from 1 wallet");
  await p.goto(SITE + "/app");
  await p.getByText("E2E bills (approve)").waitFor({ timeout: 30_000 });
  await shot(p, "11-dashboard");
  await collectTxs(p);
  await payer2.ctx.close();

  // ---------------------------------------------------------------- 8. recipient finds what they received
  const rec = await wallet(browser, RECIPIENT);
  await rec.page.goto(SITE + "/activity");
  await connect(rec.page);
  await rec.page.getByRole("tab", { name: "Received" }).click();
  await rec.page.getByRole("button", { name: "Find payments sent to me" }).click();
  await rec.page.getByText("E2E weekly (2/2)").waitFor({ timeout: 60_000 });
  await shot(rec.page, "12-activity-received");
  const received = await rec.page.locator("li").filter({ hasText: "tUSD8" }).count();
  step("recipient's Activity found received payments via chunked getLogs", { rows: received });
  await rec.ctx.close();

  // mobile layout
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const mp = await mobile.newPage();
  await mp.goto(SITE + "/");
  await mp.screenshot({ path: join(out, "13-mobile-landing.png"), fullPage: true });
  await mobile.close();

  await browser.close();
  const allLegacy = results.txs.every((t) => t.type === "0x0" && t.gasPrice);
  step("every transaction the app sent was legacy (type 0x0) with an explicit gasPrice", { count: results.txs.length, allLegacy });
  if (!allLegacy) throw new Error("non-legacy tx sent");
  writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2));
  if (results.consoleErrors.length) console.log(`\n${results.consoleErrors.length} console error(s):\n` + results.consoleErrors.slice(0, 20).join("\n"));
  console.log(`\nE2E passed: ${results.steps.length} steps. Screenshots in app/e2e/out/.`);
}

main()
  .catch(async (e) => {
    console.error("✗ E2E failed:", e.stack);
    await lastPage?.screenshot({ path: join(out, "FAILED.png"), fullPage: true }).catch(() => {});
    writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 2));
    process.exitCode = 1;
  })
  .finally(() => server?.kill());
