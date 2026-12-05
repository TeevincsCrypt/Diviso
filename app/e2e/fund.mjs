#!/usr/bin/env node
// LOCAL FORK ONLY: gives anvil account 0 test tUSD8 on the Anvil fork of Aevum by impersonating the token's
// masterMinter (possible only on a local fork). Refuses to run against any chain other than 440050.
const RPC = process.env.E2E_RPC ?? "http://127.0.0.1:8555";
const TOKEN = "0x456569838f1d43009A91ebA4263147Afd7233483";
const PAYER = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const MINTER = "0xa0Ee7A142d267C1f36714E4a8F75612F20a79720"; // anvil account 9

async function rpc(method, params = []) {
  const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const j = await r.json();
  if (j.error) throw new Error(`${method}: ${j.error.message}`);
  return j.result;
}
const word = (x) => BigInt(x).toString(16).padStart(64, "0");
const addr = (a) => a.slice(2).toLowerCase().padStart(64, "0");

if (parseInt(await rpc("eth_chainId"), 16) !== 440050) throw new Error("not the local fork (chain 440050); refusing");
const mm = "0x" + (await rpc("eth_call", [{ to: TOKEN, data: "0x35d99f35" }, "latest"])).slice(26); // masterMinter()
await rpc("anvil_setBalance", [mm, "0xDE0B6B3A7640000"]);
await rpc("anvil_impersonateAccount", [mm]);
const send = async (from, data) => {
  const h = await rpc("eth_sendTransaction", [{ from, to: TOKEN, data, type: "0x0" }]);
  const r = await rpc("eth_getTransactionReceipt", [h]);
  if (r.status !== "0x1") throw new Error("tx failed");
};
await send(mm, "0x4e44d956" + addr(MINTER) + word(10n ** 14n)); // configureMinter(minter, allowance)
await send(MINTER, "0x40c10f19" + addr(PAYER) + word(100_000n * 10n ** 6n)); // mint(payer, 100,000 tUSD8)
const bal = await rpc("eth_call", [{ to: TOKEN, data: "0x70a08231" + addr(PAYER) }, "latest"]);
console.log(`payer ${PAYER} holds ${Number(BigInt(bal) / 10n ** 6n).toLocaleString()} tUSD8 on the local fork`);
