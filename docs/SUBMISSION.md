# DoraHacks submission text

Copy into the DoraHacks "Create a new Build" form. Every address and tx hash below was checked on Aevum testnet
(chain 44005); see [TESTNET_PROOF.md](TESTNET_PROOF.md).

## Form fields

| Field | Value |
|---|---|
| Logo | `docs/brand/diviso-logo-512.png` |
| Name | Diviso |
| Brief description | Pay everyone in one move: split a tUSD8 payment between up to 50 people in one transaction on QDay Aevum, now or on a schedule released on time by an ERC-8004 keeper agent. |
| Tags | Payments, Stablecoin, AI Agent, ERC-8004, QDay, Aevum |
| Website | https://usediviso.vercel.app |
| GitHub Repo | https://github.com/TeevincsCrypt/Diviso |
| Video | the demo video's YouTube link |
| X | the launch thread's link |

## Description (Markdown)

```markdown
## Diviso: Pay everyone. In one move.

**Live app:** https://usediviso.vercel.app · **Network:** QDay Aevum testnet (chain 44005)
**Code:** https://github.com/TeevincsCrypt/Diviso · **Checked tx hashes:** [TESTNET_PROOF.md](https://github.com/TeevincsCrypt/Diviso/blob/main/docs/TESTNET_PROOF.md)

### The problem
Teams, DAOs and friend groups that pay in stablecoins send one transfer per person: slow, error-prone, and with no shared receipt. Recurring payouts need someone to remember to click on payday.

### How it works
- **Pay now:** add up to 50 wallets and each person's share. Diviso shows the exact amount everyone gets before you sign. One permit signature (or an exact-amount approval) and one transaction pays everyone. It's atomic: everyone gets paid or nobody does. The contract never holds funds, and every payout gets a shareable receipt.
- **Schedule:** deposit once for up to 24 payments. The deposit can only go to the recipients you chose. When a payment is due, the Diviso Keeper releases it (anyone can). Cancel any time for an instant refund of the unpaid part.
- **An agent you can check:** the Diviso Keeper is ERC-8004 agent #0 on Aevum. Payers rate it on chain after each scheduled payment. It holds no funds and has no special permissions.

### Proof on Aevum testnet
- Pay now: "December Salary", 1 tUSD8 to 4 people (0.25 each) in one transaction: [0xbba328cb…7d41b5](https://explorer-test.qday.info/tx/0xbba328cb0496346bcdb118758255e19a0bb6731a8718058d9ea0ecc0647d41b5)
- Schedule #3 created (0.4 tUSD8 to 4 people, due 12:24:00 UTC): [0x426259a1…8fe97c](https://explorer-test.qday.info/tx/0x426259a11aee74cb55bba9ff1c4ad884f28d162430a081770181141b5f8fe97c)
- Released by the keeper at 12:24:16 UTC, 16 seconds after it was due, with nobody clicking: [0x3742dd79…d747a8](https://explorer-test.qday.info/tx/0x3742dd79d77af2c16d9c911021f85f0f4500511483efdf4aeb94e89a7ad747a8)
- Keeper registered as ERC-8004 agent #0: [0x22bc0f8e…ac7f20](https://explorer-test.qday.info/tx/0x22bc0f8e75a72284fbac684c42a84aface52dbb2da85cbe9d083d9aeb0ac7f20)
- Payer rates the keeper 5/5 on chain: [0x40cfd5ac…722c16](https://explorer-test.qday.info/tx/0x40cfd5acd9488049766452931dbd84624d8f73ec360fc3c37ea9448445722c16)

### Aevum integration
| | Address |
|---|---|
| DivisoDistributor | `0x0dD97a8C7Dc1F143f682BD5c306BF00efc9396B9` |
| DivisoScheduler | `0x2B11046150CdC42A94C13B897bE3832265bD9f47` |
| ERC-8004 Identity Registry | `0x8506DF38bFD896Ae18D225CFF207aF1e7EDFb268` |
| ERC-8004 Reputation Registry | `0xA5E168f9b16c75BC9B71c8e8026340C8dE3722A2` |
| tUSD8 (official test stablecoin) | `0x456569838f1d43009A91ebA4263147Afd7233483` |

Aevum has no official ERC-8004 instance, so Diviso deployed the upstream registry code. Diviso also uses tUSD8 with EIP-2612 permit, Multicall3, 1,000-block log windows, legacy transactions and Shanghai-safe bytecode (checked in CI).

### Tech stack
- **Contracts:** Solidity 0.8.24 with Foundry. No owner, no admin, no fees, not upgradeable.
- **App:** React, wagmi, viem and RainbowKit, hosted on Vercel.
- **Keeper:** Bun and viem on GitHub Actions, started every few minutes by cron-job.org.
- **Tests:** 84 Foundry tests (fuzz and invariants), 4 fork tests on real tUSD8, Slither (0 High/Medium), 50 app unit tests (including 300 Solidity-generated vectors) and a 15-step browser E2E on a local Aevum fork.
- **Verifiable build:** the Aevum explorer verifier is unavailable, so the bytecode builds reproducibly and can be checked against the source.

### Safety
- Exact-amount approvals and permits. Never an unlimited allowance.
- Caps: 50 recipients per payment and 24 payments per schedule.
- Cancel means an instant refund.
- The keeper can only release payments that are due. It refuses the wrong chain or contract and never logs its key.
- Full audit trail in events and stored executions.

Known limits are in [docs/SECURITY.md](https://github.com/TeevincsCrypt/Diviso/blob/main/docs/SECURITY.md).

### Business model
Free and open source today. Possible paths: a hosted keeper network with SLAs, or an optional, disclosed fee on scheduled payments for teams that want managed payroll. Direct contract use stays free.

### Credits
Built during the challenge window. Based on Aevum Starter Kit (MIT, PQA Labs). Third-party code is listed in NOTICE.md.
```
