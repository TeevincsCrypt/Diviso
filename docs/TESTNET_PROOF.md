# Aevum testnet proof

**Status: nothing has been deployed to Aevum testnet yet.** Deployment needs the project owner's wallet (see
[DEPLOYMENT.md](DEPLOYMENT.md)). This page lists only transactions that have been checked on chain 44005 with
`scripts/verify-txs.ts`. Until then, every row is empty on purpose.

## Contracts

| Contract | Address | Deploy tx | Block | Runtime code = this repo's artifact |
|---|---|---|---|---|
| DivisoDistributor | – | – | – | – |
| DivisoScheduler | – | – | – | – |
| ERC8004RegistryDeployer | – | – | – | – |
| ERC-8004 Identity Registry (proxy) | – | (same tx) | – | – |
| ERC-8004 Reputation Registry (proxy) | – | (same tx) | – | – |

## Transactions

| # | What | Tx | Signed by | Checked |
|---|---|---|---|---|
| 1 | Register Diviso Keeper (ERC-8004 agent #?) | – | keeper wallet | – |
| 2 | Pay now: 3+ recipients with permit (`distributeWithPermit`) | – | payer | – |
| 3 | Create a schedule (`createScheduleWithPermit`) | – | payer | – |
| 4 | Keeper releases a due payment (`execute`) | – | keeper wallet (GitHub Actions run link) | – |
| 5 | Payer rates the keeper (`giveFeedback`) | – | payer | – |

## How to check any row yourself

- GitHub → **Actions** → **verify-txs** → **Run workflow** → paste the hashes. It prints status, chain id, sender,
  decoded Diviso / ERC-8004 / ERC-20 events, and for deployments whether the runtime code matches this repo's
  artifacts. It needs no keys and sends nothing.
- Or locally: `cd scripts && bun install && bun verify-txs.ts 0x… 0x…`.
- Or open each hash on https://explorer-test.qday.info.
