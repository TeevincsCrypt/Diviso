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
   `MAX_EXECUTIONS` (default 25), `EXPECTED_CHAIN_ID` (default 44005), `WATCH_MINUTES` (0–60, default 0) and
   `INTERVAL_SECONDS` (5–300, default 15).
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
7. **Watch mode** (`WATCH_MINUTES` > 0): repeats steps 4–6 every `INTERVAL_SECONDS` until the time is up, so a
   payment is released within about one interval of its due time. Each check logs the next due time when it
   changes. A network error during a check is logged and retried at the next check; a schedule whose release
   fails is not retried in the same run. A dry run is always a single pass.
8. Writes a table to the GitHub job summary. Exits 0 when everything due was released (or nothing was due), 1 on
   any failure, so a red run in the Actions tab means look.

The key is never printed: all output passes through `scrub()`, which removes the key's value (with or without
`0x`), `KEY=` assignments and URL credentials. A unit test covers this, and the E2E run checks the keeper log.

## Running it

**GitHub Actions** (`.github/workflows/keeper.yml`): a `*/5` schedule (single pass) plus a manual **Run workflow**
button with two options: **dry_run**, and **watch_minutes** (default 30), which keeps the keeper up that long so
each payment is released within about 15 seconds of its due time. `concurrency: keeper` stops two runs from
overlapping (GitHub keeps one waiting run and cancels older waiting ones, shown as grey "cancelled"). The job
timeout is 70 minutes, and only `scripts/` is checked out and installed. Setup is in [DEPLOYMENT.md, Part G](DEPLOYMENT.md#part-g-turn-on-the-keeper-github-actions-5-min).

**Locally:**
```bash
cd scripts && bun install
DIVISO_SCHEDULER_ADDRESS=0x… DRY_RUN=1 bun keeper.ts          # read-only
# to send, put KEEPER_PRIVATE_KEY in your shell from a password manager, never in a committed file
```

**Against the local fork** (what the E2E does): `RPC_URL=http://127.0.0.1:8555 EXPECTED_CHAIN_ID=440050 …`.

## GitHub's schedule is best effort

GitHub runs `*/5` schedules late under load, may skip runs, and pauses scheduled workflows in repositories with
no activity for 60 days. On this repository the scheduled runs on 5–7 Dec 2026 started at 23:58, 07:16, 16:29,
22:54 and 04:06 UTC: roughly every 6–9 hours, not every 5 minutes. Diviso is designed for this: "due" means on or after,
payments stay due until someone releases them, and the app has a **Pay now** button for anyone.

Two ways to get payments out on time:

- **For a demo or a payment you're waiting for:** Actions → **keeper** → **Run workflow** → leave
  **watch_minutes** at 30 (or up to 60) → **Run workflow**. Start it before the due time.
- **Around the clock:** an external scheduler triggers the workflow every 5 minutes (below).

1. GitHub → your avatar → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained
   tokens** → **Generate new token**. Repository access: **only** `Diviso`. Permissions: **Actions: Read and write**.
   Nothing else. Copy the token.
2. https://cron-job.org → create a free account → **Create cronjob**:
   - URL: `https://api.github.com/repos/TeevincsCrypt/Diviso/actions/workflows/keeper.yml/dispatches`
   - Schedule: every 5 minutes. Method: **POST** (Advanced tab).
   - Headers: `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`,
     `X-GitHub-Api-Version: 2022-11-28`
   - Body: `{"ref":"main","inputs":{"watch_minutes":"0"}}` (a quick single pass each time; without `inputs`
     each call would watch for the default 30 minutes)
3. Save. Each call starts a normal keeper run (same secret, same logs).

That token can only start workflows in this one repository. Revoke it any time on the same GitHub page.

## Gas

`execute` costs about 143k gas for 3 recipients and 1.55M for 50 (measured in the Foundry gas tests). At Aevum's
1 gwei that's 0.00014–0.0016 tQDAY per release, so one faucet claim (1 tQDAY) covers thousands of releases.
