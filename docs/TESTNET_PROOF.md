# Aevum testnet proof

**Status (7 Dec 2026): contracts deployed, the Diviso Keeper registered, a Pay now, a keeper-released schedule and a rating done, all checked on chain 44005.** This page lists only transactions that have been checked on chain with `scripts/verify-txs.ts` (read-only);
a row stays empty until then.

Wallets: payer / deployer `0x1bb2Bf0eD3f218E29039432F0494380f892AfCB0`, keeper `0xBcAF4B9516889e40Fae86D47FD1351a2bf4549Ea`.

## Contracts

| Contract | Address | Deploy tx | Block | Runtime code = this repo's artifact |
|---|---|---|---|---|
| DivisoDistributor | [`0x0dD97a8C7Dc1F143f682BD5c306BF00efc9396B9`](https://explorer-test.qday.info/address/0x0dD97a8C7Dc1F143f682BD5c306BF00efc9396B9) | [`0x43729d45…fa1ce8`](https://explorer-test.qday.info/tx/0x43729d45ea03580ca2da365a261d4f8603076fdf63456a150df08de281fa1ce8) | 5093735 | ✓ |
| DivisoScheduler | [`0x2B11046150CdC42A94C13B897bE3832265bD9f47`](https://explorer-test.qday.info/address/0x2B11046150CdC42A94C13B897bE3832265bD9f47) | [`0xa1ed7b26…095996`](https://explorer-test.qday.info/tx/0xa1ed7b26fa6ca193a0890a690fb9bb1f8736c75001c7fcc734ffbe3dcb095996) | 5093776 | ✓ |
| ERC8004RegistryDeployer | [`0x09e152351C1Fb24D86b34b7FE09C4F89cAB4639f`](https://explorer-test.qday.info/address/0x09e152351C1Fb24D86b34b7FE09C4F89cAB4639f) | [`0x301f298d…1db423`](https://explorer-test.qday.info/tx/0x301f298d4e4440ff9db39bcd7b16422de480e588c460e93683d8d9957f1db423) | 5093818 | ✓ |
| ERC-8004 Identity Registry (proxy) | [`0x8506DF38bFD896Ae18D225CFF207aF1e7EDFb268`](https://explorer-test.qday.info/address/0x8506DF38bFD896Ae18D225CFF207aF1e7EDFb268) | (same tx) | 5093818 | implementation `0x5c49D54193fc584D705185b1DfC4d163f9E86E14` |
| ERC-8004 Reputation Registry (proxy) | [`0xA5E168f9b16c75BC9B71c8e8026340C8dE3722A2`](https://explorer-test.qday.info/address/0xA5E168f9b16c75BC9B71c8e8026340C8dE3722A2) | (same tx) | 5093818 | implementation `0x9690f159c77dD7Fc727dEb9310003FEBEdEfEcb0` |

All three deployments: status success, chain id 44005, legacy (type 0) transactions, sent by the payer wallet.
Gas used: 1,122,125 / 2,252,077 / 6,565,648.

Read back on chain after deployment (7 Dec 2026):

- `DivisoDistributor.token()` and `DivisoScheduler.token()` = tUSD8 `0x456569838f1d43009A91ebA4263147Afd7233483`;
  `MAX_RECIPIENTS()` = 50, `MAX_PAYMENTS()` = 24.
- Identity Registry: `owner()` = payer wallet, `name()` = "AgentIdentity", `getVersion()` = "2.0.0".
- Reputation Registry: `owner()` = payer wallet, `getIdentityRegistry()` = the Identity Registry above.
- Both proxies' EIP-1967 implementation slots hold the implementations named in the `RegistriesDeployed` event.

## Transactions

| # | What | Tx | Signed by | Checked |
|---|---|---|---|---|
| 1 | Register Diviso Keeper (ERC-8004 agent #0), block 5095677 | [`0x22bc0f8e…ac7f20`](https://explorer-test.qday.info/tx/0x22bc0f8e75a72284fbac684c42a84aface52dbb2da85cbe9d083d9aeb0ac7f20) | keeper wallet | ✓ `Registered` agentId 0, owner = keeper, `agentWallet` = keeper, agentURI = https://usediviso.vercel.app/agents/diviso-keeper.json (served, lists agent #0) |
| 2a | Approve the DivisoDistributor for exactly 1 tUSD8, block 5107350 | [`0x1e12c603…ac5464`](https://explorer-test.qday.info/tx/0x1e12c60332494930457b3bd115aef4c1fda4397662d8e53846772b1961ac5464) | payer | ✓ `Approval` owner = payer, spender = DivisoDistributor, value 1000000 |
| 2b | Pay now: "December Salary", 1 tUSD8 to 4 recipients in one transaction (`distribute`), block 5107365 | [`0xbba328cb…7d41b5`](https://explorer-test.qday.info/tx/0xbba328cb0496346bcdb118758255e19a0bb6731a8718058d9ea0ecc0647d41b5) | payer | ✓ `Distributed` id 1, 4 × 2500 bps, 4 `Transfer`s of 0.25 tUSD8 |
| 3 | Create schedule #2 "December Salary": 1 payment of 0.4 tUSD8 to 4 recipients, due 11:53:00 UTC, block 5108935 | [`0x30210af8…5881dc`](https://explorer-test.qday.info/tx/0x30210af84b1c021590b126745d225bc3cfa7db92a3c8a4435adb1b7c435881dc) | payer | ✓ `ScheduleCreated` id 2, deposit `Transfer` of 0.4 tUSD8 into the DivisoScheduler |
| 4 | Diviso Keeper releases schedule #2 (`execute`), 12:07:24 UTC, block 5109898 | [`0x55c469ac…d1a2bd`](https://explorer-test.qday.info/tx/0x55c469ac2231ae9d7d7cb94535746d88784300d8f4ac93dd484a5724f6d1a2bd) | keeper wallet, [GitHub Actions run](https://github.com/TeevincsCrypt/Diviso/actions/runs/47816769223) | ✓ legacy tx, `ScheduledPaymentExecuted` id 2, executor = keeper (agent #0), 4 `Transfer`s of 0.1 tUSD8 |
| 5 | Payer rates the Diviso Keeper 5/5 for schedule #2, block 5110582 | [`0x40cfd5ac…722c16`](https://explorer-test.qday.info/tx/0x40cfd5acd9488049766452931dbd84624d8f73ec360fc3c37ea9448445722c16) | payer | ✓ `NewFeedback` agentId 0, value 5, tag1 "on-time", tag2 "diviso", endpoint https://usediviso.vercel.app/s/2. (An identical 5/5 was also sent a minute earlier in [`0x339ad9df…bac3bd`](https://explorer-test.qday.info/tx/0x339ad9df5e25cf85bb10180ab1f92a8e86b84d60099c99b375251f7669bac3bd), block 5110527, feedbackIndex 1.) |

Rows 2a, 2b, 3 and 5 went out as type-2 (EIP-1559) transactions although the app asks the wallet for legacy ones: the
wallet most likely chose the type, and Aevum accepted both. The keeper signs its own transactions and sends legacy ones.

## How to check any row yourself

- GitHub → **Actions** → **verify-txs** → **Run workflow** → paste the hashes. It prints status, chain id, sender,
  decoded Diviso / ERC-8004 / ERC-20 events, and for deployments whether the runtime code matches this repo's
  artifacts. It needs no keys and sends nothing.
- Or locally: `cd scripts && bun install && bun verify-txs.ts 0x… 0x…`.
- Or open each hash on https://explorer-test.qday.info.
