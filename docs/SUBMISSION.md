# DoraHacks submission text (draft)

Copy into the BUIDL form. Fill the ⟨…⟩ parts only with real, checked values from [TESTNET_PROOF.md](TESTNET_PROOF.md).

**Name:** Diviso

**Tagline:** Pay everyone. In one move.

**Short description (≤ 200 chars):** Split a tUSD8 payment between up to 50 people in one transaction on QDay
Aevum, now or on a schedule released by the Diviso Keeper, an ERC-8004 agent rated on chain by the payers it serves.

**Links**
- Live app: ⟨https://…vercel.app⟩
- Repository: https://github.com/TeevincsCrypt/Diviso (commit ⟨sha⟩)
- Demo video: ⟨link⟩
- Proof transactions: https://github.com/TeevincsCrypt/Diviso/blob/main/docs/TESTNET_PROOF.md

**Problem.** Teams, DAOs and friend groups that pay in stablecoins send one transfer per person: slow, error-prone,
and with no shared receipt. Recurring payouts need someone to remember to click.

**Solution.**
- **Pay now:** one permit signature + one transaction pays up to 50 recipients their exact share. It's atomic,
  never holds funds, and gives a public receipt.
- **Schedule:** deposit once; up to 24 payments are released when due by the Diviso Keeper, or by anyone. Cancel any
  time for an instant refund of what's unpaid.
- **Agent you can check:** the keeper has an ERC-8004 identity on Aevum and an on-chain reputation from the payers
  it served (on-time/late). It has no custody and no special permissions.

**Aevum integration**
- Contracts on Aevum testnet (chain 44005): DivisoDistributor ⟨addr⟩, DivisoScheduler ⟨addr⟩.
- ERC-8004: Identity ⟨addr⟩ / Reputation ⟨addr⟩ (upstream code, deployed by Diviso because Aevum has no official
  instance; QDay confirmed). Diviso Keeper = agent #⟨id⟩.
- tUSD8 with EIP-2612 permit, Multicall3, 1,000-block log windows, legacy transactions, Shanghai-safe bytecode
  (checked in CI).

**Tech.** Solidity 0.8.24 (Foundry), React + wagmi + viem + RainbowKit on Vercel, keeper in Bun + viem on GitHub
Actions. Tests: 84 Foundry tests (fuzz + invariants), 4 fork tests on real tUSD8, Slither (0 High/Medium), 50 app
unit tests including 300 Solidity-generated vectors, and a 15-step browser E2E on a local Aevum fork. The bytecode
is reproducible, so deployments can be checked against the source without the explorer verifier.

**Safety.** No admin keys or fees in the payment contracts; exact-amount approvals and permits; caps of 50
recipients and 24 payments; cancel = refund; the keeper refuses the wrong chain or contract and never logs its key;
full audit trail in events and stored executions. Known limits are in docs/SECURITY.md.

**Business model.** Free and open source today. Possible paths: a hosted keeper network with SLAs, or an optional,
disclosed fee on scheduled payments for teams that want managed payroll. Direct contract use stays free.

**Built during the challenge window.** Based on Aevum Starter Kit (MIT, PQA Labs); third-party code in NOTICE.md.
