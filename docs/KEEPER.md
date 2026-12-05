# Diviso Keeper

The Diviso Keeper is a small bot (`scripts/keeper.ts`, Bun + viem) that releases scheduled payments when they're
due. It is registered as an **ERC-8004 agent** on Aevum testnet (see [ERC8004.md](ERC8004.md)), and payers rate it
on chain.

## What it can and can't do

| | |
|---|---|
| Can | Call `DivisoScheduler.execute(id)` for a schedule whose next payment is due. That pays one payment to that schedule's own recipients. |
| Can't | Move money anywhere else, release a payment early, cancel, change recipients, or touch anything in `DivisoDistributor`. `execute` is permissionless: the keeper has exactly the same power as any visitor pressing **Pay now**. |
| Worst case if its key leaks | Someone releases payments that were already due (which anyone may do) and spends the keeper's tQDAY. Rotate the key: new account → re-register or `setAgentWallet` → update the GitHub secret. |

## Each run

Until the variable `DIVISO_SCHEDULER_ADDRESS` exists, scheduled runs show as **skipped** (grey), not failed.

1. Reads env: `KEEPER_PRIVATE_KEY` (secret), `DIVISO_SCHEDULER_ADDRESS` (variable), optional `RPC_URL`, `DRY_RUN`,
   `MAX_EXECUTIONS` (default 25), `EXPECTED_CHAIN_ID` (default 44005).
2. Refuses to continue unless the RPC's chain id is 44005, and the code at `DIVISO_SCHEDULER_ADDRESS` matches the
   DivisoScheduler artifact in this repo (immutables masked). It never sends to an unknown contract.
3. Warns if its gas balance is below 0.01 tQDAY.
4. Reads `scheduleCount` and `isDue(id)` for every schedule through Multicall3 (chunks of 200).
5. For each due schedule: simulate `execute(id)` → send a **legacy** transaction with the current gas price (up to
   3 attempts with backoff) → wait up to 90 s for the receipt → log
   `Executed schedule #id: tx 0x… (block N) · payment k/n`.
   If someone else released it first (`PaymentNotDue`, `ScheduleIsComplete`, `ScheduleIsCancelled`), that isn't an
   error.
6. Loops while payments are still due (catch-up after downtime), up to `MAX_EXECUTIONS`.
7. Writes a table to the GitHub job summary. Exits 0 when everything due was released (or nothing was due), 1 on
   any failure, so a red run in the Actions tab means look.

The key is never printed: all output passes through `scrub()`, which removes the key's value (with or without
`0x`), `KEY=` assignments and URL credentials. A unit test covers this, and the E2E run checks the keeper log.

## Running it

**GitHub Actions** (`.github/workflows/keeper.yml`): every 5 minutes plus a manual **Run workflow** button with a
dry-run option. `concurrency: keeper` stops two runs from overlapping; there's a 4-minute timeout, and only
`scripts/` is checked out and installed. Setup is in [DEPLOYMENT.md, Part G](DEPLOYMENT.md#part-g-turn-on-the-keeper-github-actions-5-min).

**Locally:**
```bash
cd scripts && bun install
DIVISO_SCHEDULER_ADDRESS=0x… DRY_RUN=1 bun keeper.ts          # read-only
# to send, put KEEPER_PRIVATE_KEY in your shell from a password manager, never in a committed file
```

**Against the local fork** (what the E2E does): `RPC_URL=http://127.0.0.1:8555 EXPECTED_CHAIN_ID=440050 …`.

## GitHub's schedule is best effort

GitHub runs `*/5` schedules late under load (10–20 minutes is common), may skip runs, and pauses scheduled
workflows in repositories with no activity for 60 days. Diviso is designed for this: "due" means on or after,
payments stay due until someone releases them, and the app has a **Pay now** button for anyone.

For tighter timing, an external scheduler can trigger the same workflow:

1. GitHub → your avatar → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained
   tokens** → **Generate new token**. Repository access: **only** `Diviso`. Permissions: **Actions: Read and write**.
   Nothing else. Copy the token.
2. https://cron-job.org → create a free account → **Create cronjob**:
   - URL: `https://api.github.com/repos/TeevincsCrypt/Diviso/actions/workflows/keeper.yml/dispatches`
   - Schedule: every 5 minutes. Method: **POST** (Advanced tab).
   - Headers: `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`,
     `X-GitHub-Api-Version: 2022-11-28`
   - Body: `{"ref":"main"}`
3. Save. Each call starts a normal keeper run (same secret, same logs).

That token can only start workflows in this one repository. Revoke it any time on the same GitHub page.

## Gas

`execute` costs about 143k gas for 3 recipients and 1.55M for 50 (measured in the Foundry gas tests). At Aevum's
1 gwei that's 0.00014–0.0016 tQDAY per release, so one faucet claim (1 tQDAY) covers thousands of releases.
