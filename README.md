<p align="center"><img src="app/public/diviso-mark.svg" width="72" alt="Diviso logo"></p>

# Diviso

**Pay everyone. In one move.** Diviso splits a tUSD8 payment between up to 50 people in one atomic transaction
on **QDay Aevum testnet** (chain `44005`), either now or on a schedule. Scheduled payments are released by the
**Diviso Keeper**, an ERC-8004 agent that payers rate on chain.

> **Status (5 Dec 2026):** contracts, web app, keeper, tests and docs are done and pass locally and in CI. The full
> flow has run end to end in a browser against a local fork of Aevum ([TESTING.md](docs/TESTING.md)).
> **Contracts are deployed on Aevum testnet (7 Dec 2026)** and checked on chain: addresses below, proof in
> [docs/TESTNET_PROOF.md](docs/TESTNET_PROOF.md). Demo transactions are being added there as they happen.

| Pay now | Released by the keeper | Deploy from the browser |
|---|---|---|
| ![Review step](docs/screenshots/local-fork/05-pay-review.png) | ![Schedule paid by the Diviso Keeper](docs/screenshots/local-fork/08-schedule-executed-by-keeper.png) | ![Deploy page](docs/screenshots/local-fork/02-deploy-before-sign.png) |

<sub>Screenshots from the E2E run on a local Aevum fork (chain 440050), not from testnet.</sub>

## The problem

Paying a team, a group of contributors or a shared bill in stablecoins means one transfer per person: slow, easy to
get wrong, with no shared receipt. Recurring payouts depend on someone remembering to click.

## What Diviso does

- **Pay now.** Add up to 50 addresses with a % each and see the exact tUSD8 per person. Sign one permit for exactly
  the total, send one transaction, and everyone is paid. If any transfer fails, nobody is. The receipt is public.
- **Schedule.** Deposit once for up to 24 payments (one-off, weekly, every 2 weeks, monthly; set in your own time
  zone). Each payment is released when due by the Diviso Keeper, or by anyone. Cancel any time for an instant refund
  of the unpaid part.
- **A keeper you can check.** The keeper has an ERC-8004 identity on Aevum (who it is, its wallet, its code) and an
  on-chain reputation from the payers it served, tagged on-time or late. It has no custody and no special permission:
  it can only release a payment that's already due, to the recipients the payer chose.

## How it works

```mermaid
flowchart LR
  P["Payer's wallet"] -- "permit + 1 tx" --> D["DivisoDistributor"] -- "transferFrom × n" --> R["Recipients"]
  P -- "permit + deposit" --> S["DivisoScheduler<br/>(escrow)"]
  K["Diviso Keeper<br/>GitHub Actions · ERC-8004 agent"] -- "execute(id) when due" --> S -- "one payment" --> R
  P -- "rate 1–5" --> REP["ERC-8004 Reputation"]
  K -. "identity" .- ID["ERC-8004 Identity"]
```

More diagrams (permit flow, keeper loop, browser deployment, data reads) are in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Aevum integration

| | |
|---|---|
| Smart contracts | `DivisoDistributor` and `DivisoScheduler` (Solidity 0.8.24, Shanghai EVM), deployed from the app's `/deploy` page with legacy transactions |
| ERC-8004 | Upstream Identity + Reputation registries, deployed in one transaction (Aevum has no official instance; QDay confirmed). Diviso Keeper registered as an agent; payers give feedback. [docs/ERC8004.md](docs/ERC8004.md) |
| QDay assets | tUSD8 `0x456569838f1d43009A91ebA4263147Afd7233483` (EIP-2612 permit, domain `tUSD8`/`2`, checked on chain) |
| Aevum specifics | HTTPS RPC (no WebSocket), Multicall3 reads, `eth_getLogs` in ≤1,000-block windows, legacy txs at the RPC's gas price, CI guard against Cancun opcodes |

Network facts were checked against the [aevum-starter-kit](https://github.com/qday-io/aevum-starter-kit) and the
live RPC: chain id 44005, RPC `https://rpc-test.qday.info`, explorer https://explorer-test.qday.info, tQDAY gas at
1 gwei, 30M block gas limit, ~1 s blocks, faucet https://faucet.qday.info.

## Deployed addresses (Aevum testnet, chain 44005)

| Contract | Address |
|---|---|
| DivisoDistributor | [`0x0dD97a8C7Dc1F143f682BD5c306BF00efc9396B9`](https://explorer-test.qday.info/address/0x0dD97a8C7Dc1F143f682BD5c306BF00efc9396B9) |
| DivisoScheduler | [`0x2B11046150CdC42A94C13B897bE3832265bD9f47`](https://explorer-test.qday.info/address/0x2B11046150CdC42A94C13B897bE3832265bD9f47) |
| ERC-8004 Identity Registry | [`0x8506DF38bFD896Ae18D225CFF207aF1e7EDFb268`](https://explorer-test.qday.info/address/0x8506DF38bFD896Ae18D225CFF207aF1e7EDFb268) |
| ERC-8004 Reputation Registry | [`0xA5E168f9b16c75BC9B71c8e8026340C8dE3722A2`](https://explorer-test.qday.info/address/0xA5E168f9b16c75BC9B71c8e8026340C8dE3722A2) |

Deployment transactions and on-chain checks: [docs/TESTNET_PROOF.md](docs/TESTNET_PROOF.md).

Bytecode is reproducible (no metadata hash), so anyone can rebuild it and compare with what's deployed. Creation
bytecode keccak256 for this commit:

| Contract | keccak256(creation bytecode) |
|---|---|
| DivisoDistributor | `0x08b04be4cada931fb6b4caa4a43bc2e05df8d490e121f22ed56e6f98ef3690a7` |
| DivisoScheduler | `0xc69250ae50c726c9b9bb254c66d4e5169c82f77b7ccd7d3a7287dad592e94ff1` |
| ERC8004RegistryDeployer | `0xe262b73b73791951f6a7a9459bad82f8cc89a441143d44f4be1a4cf41563db65` |

## Deploy it yourself

[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) is a click-by-click guide for beginners: wallets and faucet → Vercel →
deploy the contracts from `/deploy` with your browser wallet → env vars → register the keeper → GitHub Actions
keeper → proof transactions. No private key ever goes into a chat or a file in the repo.

## Run and test locally

Needs Node 22 + pnpm 10, [Foundry](https://book.getfoundry.sh/getting-started/installation) 1.7.1, and Bun 1.x.

```bash
git clone --recursive https://github.com/TeevincsCrypt/Diviso.git && cd Diviso
make build test          # contracts: compile, Shanghai check, 84 tests
make test-fork           # 4 tests against the real tUSD8 on a local fork (read-only)
cd app && pnpm install && cp .env.example .env.local && pnpm dev    # web app on http://localhost:5173
cd ../scripts && bun install && bun test                             # keeper + verifier
```

`make help` lists everything (`gas`, `lint`, `slither`, `app-check`, `scripts-check`, `e2e`, `keeper-dry`). For the
browser E2E, run `make fork` in one terminal and `make e2e` in another.

| Check | Result |
|---|---|
| Foundry unit + fuzz + invariant | 84 passed |
| Fork tests on real tUSD8 | 4 passed |
| Slither | 0 High / 0 Medium in Diviso contracts |
| App unit tests (incl. 300 Solidity-generated split vectors) | 50 passed |
| Keeper / verifier tests | 3 passed |
| Browser E2E on a local Aevum fork | 15 steps passed, 0 console errors, all txs legacy |

## Repository

| Path | What |
|---|---|
| `contracts/` | Foundry project: `DivisoDistributor`, `DivisoScheduler`, `DivisoAllocation`, ERC-8004 registries + deployer, tests |
| `app/` | Vite + React + TypeScript + Tailwind + wagmi + viem + RainbowKit; deployed on Vercel with root directory `app` |
| `scripts/` | `keeper.ts` (Diviso Keeper) and `verify-txs.ts` (read-only proof checker), Bun + viem |
| `.github/workflows/` | `ci.yml`, `keeper.yml` (every 5 min + manual), `verify-txs.yml` (manual) |
| `tools/` | Shanghai opcode check, Slither runner |
| `docs/` | [ARCHITECTURE](docs/ARCHITECTURE.md) · [DEPLOYMENT](docs/DEPLOYMENT.md) · [KEEPER](docs/KEEPER.md) · [ERC8004](docs/ERC8004.md) · [SECURITY](docs/SECURITY.md) · [TESTING](docs/TESTING.md) · [TESTNET_PROOF](docs/TESTNET_PROOF.md) · [REQUIREMENTS](docs/REQUIREMENTS.md) · [DEMO_SCRIPT](docs/DEMO_SCRIPT.md) · [SUBMISSION](docs/SUBMISSION.md) |

## Safety in one paragraph

No admin, owner, fee or upgrade key in the payment contracts. Approvals and permits are for the exact amount only.
Hard caps: 50 recipients, 24 payments. Cancel refunds immediately. The keeper can only release payments that are
already due, checks the chain and the contract's bytecode before sending, and never logs its key. Every payment
leaves an event and a stored record of who released it. Testnet only, not audited. Details and known risks:
[docs/SECURITY.md](docs/SECURITY.md).

## License and credits

MIT, see [LICENSE](LICENSE). Based on Aevum Starter Kit (MIT, PQA Labs). ERC-8004 registries from
[erc-8004/erc-8004-contracts](https://github.com/erc-8004/erc-8004-contracts). Third-party details are in
[NOTICE.md](NOTICE.md).
