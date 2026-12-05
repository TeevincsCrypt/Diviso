# Diviso architecture

## Components

```mermaid
flowchart LR
  subgraph Browser["Browser (Vercel static site, app/)"]
    UI["React app<br/>wagmi + viem + RainbowKit"]
  end
  W["User's wallet<br/>(MetaMask, Rabby…)"]
  subgraph Aevum["QDay Aevum testnet · chain 44005 · Shanghai EVM"]
    T["tUSD8<br/>(USDC-style, EIP-2612)"]
    D["DivisoDistributor<br/>instant splits, no custody"]
    S["DivisoScheduler<br/>escrowed scheduled splits"]
    I["ERC-8004 Identity Registry<br/>(UUPS proxy)"]
    R["ERC-8004 Reputation Registry<br/>(UUPS proxy)"]
    M["Multicall3"]
  end
  subgraph GH["GitHub Actions"]
    K["Diviso Keeper<br/>scripts/keeper.ts (Bun)"]
  end
  UI -- "reads (HTTPS JSON-RPC, Multicall3, ≤1,000-block getLogs)" --> Aevum
  UI -- "asks to sign" --> W
  W -- "legacy txs / EIP-712 permits" --> D & S & I & R
  D -- "transferFrom payer → each recipient" --> T
  S -- "pull deposit / pay recipients / refund" --> T
  K -- "isDue (Multicall3)" --> S
  K -- "execute(id), legacy tx" --> S
  I -. "agent #N = Diviso Keeper,<br/>agentWallet = keeper wallet" .- K
  R -. "payers rate the keeper" .- I
```

- **No backend.** The site is static. Every number on screen is read from the chain at view time. The address book
  lives in the browser's localStorage.
- **No admin keys in Diviso's payment contracts:** no owner, no fees, no pause, no upgrade. The token address is
  immutable.
- The **ERC-8004 registries** are upstream's unmodified UUPS implementations, deployed by Diviso because Aevum has
  no official instance. The payment contracts don't depend on them.

## Contracts

| Contract | State | Entry points |
|---|---|---|
| `DivisoDistributor` | Payout records: payer, block, time, count, total. Recipients/amounts are in the `Distributed` event. | `distribute`, `distributeWithPermit`; views `getDistribution`, `payerDistributionIds`, `previewAmounts` |
| `DivisoScheduler` | Schedules: recipients, bps, amount per payment, ≤24 due times, executions (executor, block, time), cancelled flag | `createSchedule`, `createScheduleWithPermit`, `execute` (anyone, when due), `cancel` (payer); views `getSchedule`, `isDue`, `payerScheduleIds`… |
| `DivisoAllocation` (library) | none | `validate`, `amounts` (floor per share, remainder to the last recipient), `requirePayable` |
| `ERC8004RegistryDeployer` | immutables only | constructor: deploys bootstrap + implementations + 2 proxies, initializes them, hands ownership to `owner_` |

Limits: 1–50 recipients, 1–24 payments, name 1–64 bytes, shares in basis points summing to 10,000.

## Flow 1: Pay now (permit)

```mermaid
sequenceDiagram
  actor P as Payer
  participant A as App
  participant W as Wallet
  participant D as DivisoDistributor
  participant T as tUSD8
  P->>A: names, %, total
  A->>A: validate (same rules as the contract) + exact amounts
  A->>D: read balance, allowance, token DOMAIN_SEPARATOR (permit available?)
  P->>A: Review → tick "I checked" → Pay
  A->>W: eth_signTypedData_v4 Permit(owner, spender=D, value=total, nonce, deadline=+20 min)
  W-->>A: signature (no gas)
  A->>D: simulate distributeWithPermit(...)
  A->>W: send legacy tx (type 0, gasPrice, chain 44005)
  W->>D: distributeWithPermit(name, recipients, bps, total, deadline, v, r, s)
  D->>T: permit (try/catch: a front-run permit is fine if the allowance is there)
  D->>D: validate, compute amounts, store record, emit Distributed
  loop each recipient
    D->>T: transferFrom(payer → recipient, amount_i)
  end
  A->>A: parse Distributed → /d/:id receipt
```

If a wallet can't sign permits, the app falls back to **approve exact total → distribute** (never an unlimited
approval). Any failing transfer (e.g. a blocklisted recipient) reverts everything.

## Flow 2: Scheduled payment, released by the keeper

```mermaid
sequenceDiagram
  actor P as Payer
  participant S as DivisoScheduler
  participant K as Diviso Keeper (GitHub Actions, every 5 min)
  actor X as Anyone
  participant R as ERC-8004 Reputation
  P->>S: createScheduleWithPermit(..., amountPerPayment, dueTimes[≤24], sig)
  S->>S: pull deposit = amount × n (balance-delta checked), emit ScheduleCreated
  loop every run
    K->>S: chainId == 44005? bytecode == DivisoScheduler artifact?
    K->>S: isDue(1..n) via Multicall3
    alt a payment is due
      K->>S: simulate execute(id)
      K->>S: execute(id) (legacy tx)
      S->>S: pay ONE payment to the schedule's recipients, record executor
    end
  end
  X-->>S: execute(id) also works ("Pay now" button) when the keeper is late
  P-->>S: cancel(id) → refund of unpaid payments
  P->>R: giveFeedback(agentId, 1–5, tag "on-time"/"late", "diviso")
```

"Due" means **on or after** the due time. Missed payments stay due and are released one per call (catch-up).

## Flow 3: Deployment from the browser

```mermaid
flowchart TD
  A["Vercel deploy #1<br/>network vars only"] --> B["/deploy: connect payer wallet on 44005"]
  B --> C["Card shows: bytecode keccak256, size, solc/EVM,<br/>constructor args (tUSD8 read from chain), data hash, gas × gasPrice"]
  C --> D["Sign legacy contract-creation tx"]
  D --> E["Receipt → address + deploy block"]
  E --> F["Read back: runtime code vs artifact (immutables masked),<br/>token(), limits; registries: owners, EIP-1967 slots, impl code"]
  F -->|all ✓| G["Env lines printed (only verified contracts)"]
  F -->|any ✗| H["Not added to env lines"]
  G --> I["Vercel env vars + redeploy"]
  I --> J["/agent: keeper wallet registers → VITE_KEEPER_AGENT_ID"]
  J --> K["Vercel redeploy → app fully configured"]
```

The bytecode is built with `bytecode_hash = "none"` and `cbor_metadata = false`, so `forge build` from this repo
reproduces the deployed runtime code byte for byte (immutables aside). That's how anyone can verify the deployment
while the Aevum explorer's verifier is broken: `scripts/verify-txs.ts` does exactly this comparison.

## Reading data within Aevum's limits

| Need | How |
|---|---|
| Your payouts and schedules | Contract views (`payer*Ids`, `getSchedule`) batched through Multicall3. No log scanning. |
| Receipt details and tx hash | One `eth_getLogs` on the single block stored in the record |
| Payments you received | Recipients aren't indexed, so the Activity page scans `Distributed` / `ScheduledPaymentExecuted` newest first in 1,000-block windows (Aevum's limit), 50,000 blocks per click, at most 3 requests in flight, retries with backoff. A failed window shows an error, never an empty list. |
| Keeper reputation | `getClients` + `readAllFeedback`; the exact average is computed in the app (the registry's `getSummary` rounds down) and shown with the number of distinct raters. |

## Configuration

All configuration is public `VITE_*` environment variables, validated at startup (`app/src/lib/config.ts`). There
are three levels, so `/deploy` works before the contracts exist:

| Level | Variables | Unlocks |
|---|---|---|
| Network | `VITE_CHAIN_ID`, `VITE_RPC_URL`, `VITE_TOKEN_ADDRESS` | site, `/deploy`, `/how`, `/recipients` |
| Contracts | `VITE_DIVISO_DISTRIBUTOR_ADDRESS`, `…_DEPLOY_BLOCK`, `VITE_DIVISO_SCHEDULER_ADDRESS`, `…_DEPLOY_BLOCK` | pay, schedule, dashboard, activity |
| ERC-8004 | `VITE_ERC8004_IDENTITY`, `VITE_ERC8004_REPUTATION`, `VITE_KEEPER_AGENT_ID` | keeper identity, badges, ratings |
| Optional | `VITE_KEEPER_ADDRESS`, `VITE_WC_PROJECT_ID`, `VITE_SITE_URL`, `VITE_REPO_URL` | |

Keeper (GitHub Actions): secret `KEEPER_PRIVATE_KEY`, optional secret `RPC_URL`, variable `DIVISO_SCHEDULER_ADDRESS`.

Only chain ids 44005 (Aevum testnet), 440050 (local fork) and 31337 (local anvil) are accepted. There is no mainnet
configuration.
