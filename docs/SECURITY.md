# Diviso security notes

Scope: `DivisoDistributor`, `DivisoScheduler`, `DivisoAllocation`, and Diviso's ERC-8004 deployment helpers
(`ERC8004RegistryDeployer`, `RegistryBootstrap`). The ERC-8004 registry implementations are upstream code
(erc-8004/erc-8004-contracts @ `b9e466c`), vendored unmodified; we report Slither's output for them but did not
audit them.

**This is a hackathon build on a testnet. The contracts have not been audited.**

## Design at a glance

| | DivisoDistributor | DivisoScheduler |
|---|---|---|
| Holds funds? | Never. `transferFrom(payer → recipient)` per recipient in one tx. | Yes: the deposit for unpaid payments, until paid or cancelled. |
| Who can move funds? | Only the payer, in their own transaction. | `execute(id)`: anyone, only to the schedule's recipients, only when due, one payment per call. `cancel(id)`: only the payer, refund only to the payer. |
| Admin / owner / upgrade / fees | None | None |
| Token | Immutable, set at deploy (tUSD8) | Immutable, set at deploy (tUSD8) |
| Reentrancy | `nonReentrant` (classic OZ `ReentrancyGuard`, no transient storage) on every state-changing entry point | Same |

Approvals: the app asks for the **exact** total (or deposit), never an unlimited allowance. With
`distributeWithPermit` / `createScheduleWithPermit` the signed permit is for that exact value.

## Threat model

| Threat | Mitigation |
|---|---|
| Payer error: wrong split, duplicate, typo'd address | On-chain validation: 1–50 recipients, no zero address, no duplicates, no token/contract address as recipient, bps > 0 and summing to 10,000, name 1–64 bytes, amount > 0, no share rounding to 0. The app's review step shows every address and exact amount before signing, and requires an "I checked" tick. |
| Rounding loss or dust | `amount_i = floor(total * bps_i / 10000)`; the last recipient gets `total - sum(others)`. Amounts always sum to the total (fuzzed: 1,000 runs locally, 5,000 in CI). |
| Partial payment | Atomic: any failing transfer reverts the whole transaction (tested, including a blocklisted recipient). |
| Permit front-running (griefing) | `permit` is wrapped in `try/catch`; if it fails but the allowance already covers the amount, the call proceeds (tested). |
| Stolen permit signature | A permit only lets *this contract* pull the exact amount, and only on the payer's own call: `distribute*` and `create*` pull from `msg.sender`, never from a signature's owner. |
| Keeper key compromise | The keeper has **no custody and no privileges**: `execute` is permissionless, pays only the schedule's recipients, only when due. A stolen keeper key can at worst release a payment that was already due (which anyone could do) and spend the keeper's tQDAY gas. |
| Keeper downtime | Anyone can call `execute` (the schedule page has a **Pay now** button when a payment is due). Missed payments stay due and can be caught up one per call. |
| Payer wants out | `cancel` refunds every unpaid payment immediately. |
| Escrow accounting drift | Invariant-tested: scheduler balance == Σ `remainingDeposit` and deposits == paid + refunded + escrowed (256 runs × 64 calls; 16,384 calls with 0 reverts). Fee-on-transfer tokens are rejected at create (`UnexpectedBalanceChange`). |
| Funds sent to the contract by mistake | Recipients can't be the token or the Diviso contract. Tokens sent directly to either contract (outside Diviso's functions) are unrecoverable: there is no admin to rescue them. For the scheduler that would only make its balance exceed the escrow; it doesn't break accounting. |
| Unbounded loops / gas griefing | Hard caps: 50 recipients, 24 payments. Measured worst case: `distribute` with 50 recipients ≈ 2.16M gas; `createSchedule` 50 × 24 ≈ 2.21M; `execute` with 50 recipients ≈ 1.55M; `getSchedule` 50 × 24 ≈ 0.12M (eth_call). Aevum's block gas limit is 30M. |
| Cancun opcodes on a Shanghai chain | `evm_version = "shanghai"`, classic `ReentrancyGuard`, and `tools/check-shanghai.mjs` in CI (fails on reachable TLOAD/TSTORE/MCOPY/blob opcodes or any non-shanghai artifact). |

## Known risks (by design, documented)

1. **USDC-style blocklist.** tUSD8 is a FiatTokenV2-style token. If any recipient (or the payer) is
   blocklisted, `distribute` reverts entirely and `execute` reverts for that schedule. Remedy: remove the
   recipient and retry, or `cancel` the schedule (the refund goes to the payer).
2. **Cancel/execute race.** `execute` is permissionless. When a payment is already due, a payer's `cancel` and
   someone's `execute` can be mined in either order; if `execute` lands first, that due payment goes out and
   `cancel` refunds the rest. Due means owed; this is intentional.
3. **Time.** Due times use `block.timestamp`. Validators can skew it by seconds, not hours; payments are
   scheduled at minute/day granularity. The app states on the schedule form and on /how that "due" means "on or after", not "exactly at".
4. **Token trust.** The token is trusted (immutable, set at deploy). Diviso assumes a standard, non-rebasing,
   non-fee ERC-20 with EIP-2612 permit (tUSD8).
5. **ERC-8004 registries are upgradeable and owned by the Diviso deployer wallet.** Upstream's registries are
   UUPS proxies; there is no official ERC-8004 deployment on Aevum (confirmed by QDay in Discord, and no code at
   the canonical addresses on chain 44005), so Diviso deploys its own instance with upstream's unmodified
   implementations. The owner can upgrade them. Diviso's payment contracts do **not** depend on the registries:
   reputation is informational only and can never move funds.
6. **Reputation is Sybil-able in general.** Upstream ERC-8004 blocks self-feedback from the agent's owner, and
   the app only offers the "rate the keeper" button to payers whose schedule the keeper executed, but anyone can
   call `giveFeedback` directly. The app shows the number of distinct raters next to the average.

## Slither (0.11.6, run per file with solc 0.8.24, `--evm-version shanghai`)

Run: `./tools/slither.sh`. CI fails on any Medium/High finding in `DivisoDistributor` or `DivisoScheduler`.
(Slither cannot compile the whole Foundry project because it fails to resolve upstream `ERC1967Proxy.sol`'s
`import ... as OZProxy` alias, so the script analyses each file with solc directly.
`ERC8004RegistryDeployer` imports that file and is therefore not analysed by Slither; it is covered by
`test/ERC8004.t.sol`.)

### Diviso contracts: 0 High, 0 Medium

| Contract | Impact | Detector | Status |
|---|---|---|---|
| DivisoScheduler | Medium | `uninitialized-local` (`allocated` in `_amounts`) | **Fixed**: explicit `= 0` (Solidity zero-initializes anyway; no behaviour change). |
| DivisoScheduler | Medium | `unused-return` (`amountsStrict` called for its revert only) | **Fixed**: replaced by `DivisoAllocation.requirePayable(total, amounts)`, which returns nothing. |
| DivisoDistributor, DivisoScheduler | Low | `reentrancy-benign`: state written after the `permit` call | Accepted. The token is the immutable, trusted tUSD8; both entry points are `nonReentrant`; the permit's effect (an allowance) is re-checked by `transferFrom`. |
| DivisoDistributor | Low | `timestamp` in `getDistribution` | False positive: the comparison is `payer == address(0)` on a struct that also holds a timestamp. |
| DivisoScheduler | Low (×3) | `timestamp` in `execute`, `_isDue`, `_validateDueTimes` | By design: schedules are wall-clock (see Known risk 3). |

### Diviso ERC-8004 helper

| Contract | Impact | Detector | Status |
|---|---|---|---|
| RegistryBootstrap | Low | `missing-zero-check` on `identityRegistry_` | Intentional: the Identity Registry proxy is bootstrapped with `address(0)` (it has no parent registry). The bootstrap is replaced by the real implementation in the same transaction. |

### Upstream ERC-8004 registries (vendored unmodified, reported only)

| Contract | Impact | Detector | Notes |
|---|---|---|---|
| ReputationRegistryUpgradeable | Medium (×7) | `uninitialized-local` | Locals rely on Solidity's zero-initialization. No bug. |
| IdentityRegistryUpgradeable | Medium | `unused-return` from `ECDSA.tryRecover` | The ignored value is the third return (`bytes32 errArg`); the code checks both `err` and the recovered address, then falls back to ERC-1271. No bug. |
| IdentityRegistryUpgradeable | Low | `timestamp` in `setAgentWallet` deadline checks | By design. |

## Tests (Foundry 1.7.1, solc 0.8.24, evm shanghai)

84 Foundry tests pass, plus 4 fork tests against the real tUSD8 on Aevum testnet (run with `make test-fork`). App,
keeper and browser E2E results are in [TESTING.md](TESTING.md). Covered: every validation revert, remainder math,
events, zero custody, permit (happy path, front-run, expired, wrong signer, wrong amount), schedule lifecycle,
catch-up after downtime, cancel refund math and race, non-payer cancel, double execute, executor
permissionlessness, blocklisted recipient, fee-on-transfer rejection, 50-recipient / 24-payment gas limits,
fuzzing and invariants, ERC-8004 deployment, initializer replay protection, upgrade authorization,
keeper registration and the self-feedback guard.

## Off-chain components

| Component | Risk | Mitigation |
|---|---|---|
| Keeper key in GitHub Actions | Leak via logs or a malicious workflow change | Key only in an encrypted repository secret; every output passes through `scrub()` (unit-tested); the keeper checks chain id 44005 and the scheduler's bytecode before sending; the keeper wallet holds only gas. A leaked key can't move user funds (see "Keeper key compromise"). |
| Static website | A tampered front end could ask users to sign something else | Hosted from this repo by Vercel; the review step shows every address and amount, and the wallet shows the permit's spender and exact value; `frame-ancestors 'none'` blocks clickjacking. Users can check contract addresses on /how and /deploy. |
| Deployment from the browser | Deploying the wrong bytecode or token | `/deploy` shows the creation bytecode hash (reproducible from this repo), the tUSD8 constructor argument read back from chain, and a gas estimate before signing; after deploying it reads the contract back and only prints env lines for contracts whose runtime code matches the artifact. |
| Explorer verification unavailable | Users can't read verified source on the explorer | Reproducible bytecode (`bytecode_hash = "none"`, `cbor_metadata = false`) + `scripts/verify-txs.ts` compares deployed code with this repo. |

## Reporting

Open a GitHub issue on this repository (testnet only; no bug bounty).
