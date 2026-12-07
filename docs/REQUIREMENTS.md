# DoraHacks Aevum Builder Challenge #1: requirements → evidence

Status key: ✅ done in this repo · ⏳ needs the owner's wallet / accounts (steps in [DEPLOYMENT.md](DEPLOYMENT.md))

## Submission requirements

| Requirement | Status | Where |
|---|---|---|
| Public GitHub repository | ✅ public | https://github.com/TeevincsCrypt/Diviso |
| Aevum integration: smart contracts | ✅ deployed | DivisoDistributor `0x0dD97a8C7Dc1F143f682BD5c306BF00efc9396B9`, DivisoScheduler `0x2B11046150CdC42A94C13B897bE3832265bD9f47` on chain 44005 ([TESTNET_PROOF.md](TESTNET_PROOF.md)) |
| Aevum integration: ERC-8004 | ✅ deployed · keeper registered as agent #0 · rated on chain | Identity + Reputation registries, keeper agent, ratings ([ERC8004.md](ERC8004.md)) |
| Aevum integration: QDay assets/dapps | ✅ | tUSD8 (official test stablecoin, EIP-2612 permit), Multicall3, faucet links, explorer links |
| Live deployment | ✅ | https://usediviso.vercel.app |
| Demo video 3–5 min (top 5) | ✅ 2:16 demo · ⏳ 3–5 min cut if in the top 5 | [brand/demo](brand/demo/README.md), script in [DEMO_SCRIPT.md](DEMO_SCRIPT.md) |
| Docs: problem, architecture, workflows, tech | ✅ | [README](../README.md), [ARCHITECTURE.md](ARCHITECTURE.md) (flowcharts), [KEEPER.md](KEEPER.md), [ERC8004.md](ERC8004.md) |
| Verified source code | ✅ reproducible build · explorer verification unavailable | The Aevum explorer verifier is broken (per the starter kit), so the contracts build byte-for-byte reproducibly and `/deploy` + `verify-txs` compare deployed code with this repo ([TESTING.md](TESTING.md#reproducible-bytecode)). Link the exact commit in the submission. |
| Code written during the build window (16 Nov–11 Dec) | ✅ | git history; third-party code listed in [NOTICE.md](../NOTICE.md) |
| Test tokens only | ✅ | testnet chain ids only; no mainnet config |

## Judging criteria

| Criterion | What Diviso shows |
|---|---|
| **User experience** | One-screen editor with live exact amounts, even split, saved teams; review step with every address and amount; one signature + one transaction (permit); plain-language errors for every revert; wrong-network bar that adds Aevum; mobile layout; loading, empty and error states kept apart. |
| **Demo with tx hashes / explorer links** | Every payout, schedule payment, rating and deployment links to the explorer; receipts are shareable; [TESTNET_PROOF.md](TESTNET_PROOF.md) lists checked hashes. |
| **Docs: flowcharts, env vars, addresses, reproduction** | [ARCHITECTURE.md](ARCHITECTURE.md) (mermaid diagrams, env table), [DEPLOYMENT.md](DEPLOYMENT.md), [TESTING.md](TESTING.md), [TESTNET_PROOF.md](TESTNET_PROOF.md). |
| **Innovation / agentic mechanics** | A keeper agent with an ERC-8004 identity whose reputation comes from the payers it served ("on-time"/"late" tags), with no custody or privileges. Agents are rated on outcomes that can be checked on chain. |
| **Technical quality** | Permit with front-run-safe fallback; exact-amount approvals; schedules with catch-up; Multicall3 reads; 1,000-block log windows with retries; async confirmations with a "still confirming" state and no double send; keeper simulate → send → retry → receipt; reproducible bytecode; fuzz + invariant tests; fork tests on real tUSD8; Slither; browser E2E. |
| **Real-world utility / business model** | Payroll, contributor rewards and shared bills in a USDC-style stablecoin. Today: free and open source. Possible model: an optional, transparent fee on scheduled payments or a hosted keeper network with SLAs; the contracts stay fee-free for direct use. |
| **Safety** | Least privilege (no admin, keeper can only release due payments), spend caps (exact approvals/permits, 50 recipients, 24 payments), revocation (cancel = instant refund; permits expire in 20 min), audit trail (events + stored executions with executor and block), keeper refuses wrong chain/contract, key never logged. [SECURITY.md](SECURITY.md). |
