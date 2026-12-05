# Diviso

**Pay everyone. In one move.** Diviso splits a tUSD8 payment between up to 50 people in one atomic transaction on
**QDay Aevum testnet** (chain `44005`), either now or automatically on a schedule released by the
**Diviso Keeper**, an ERC-8004 agent.

> Status: **Phase 1 (contracts + tests) done.** Web app, keeper, deployment and proof transactions come next.
> Nothing is deployed to Aevum testnet yet; no addresses or transaction hashes are listed until they exist and
> have been verified.

## What's here so far

| Path | What |
|---|---|
| `contracts/src/DivisoDistributor.sol` | Instant split: pulls from the payer straight to each recipient, never holds funds. `distribute` and `distributeWithPermit` (one signature + one tx). |
| `contracts/src/DivisoScheduler.sol` | Escrowed scheduled / recurring splits: up to 24 payments, released by anyone (normally the keeper) when due; the payer can cancel for a refund of the unpaid remainder. |
| `contracts/src/lib/DivisoAllocation.sol` | Shared validation and split math (remainder to the last recipient). |
| `contracts/src/erc8004/` | Upstream ERC-8004 Identity + Reputation registries (unmodified) and a one-transaction deployer, because Aevum has no official ERC-8004 deployment. |
| `contracts/test/` | Unit, fuzz, invariant, gas and fork tests. |
| `tools/check-shanghai.mjs` | CI guard against Cancun-only opcodes (Aevum runs the Shanghai EVM). |
| `docs/SECURITY.md` | Threat model, known risks, Slither findings. |

## Aevum facts this build relies on

Checked against the official [aevum-starter-kit](https://github.com/qday-io/aevum-starter-kit) and the live RPC:

| | |
|---|---|
| Chain ID | `44005` (`0xabe5`) |
| RPC | `https://rpc-test.qday.info` (HTTPS only, no WebSocket) |
| Explorer | https://explorer-test.qday.info |
| Gas | tQDAY (18 decimals), gas price 1 gwei, block gas limit 30M, ~1 s blocks |
| tUSD8 | [`0x456569838f1d43009A91ebA4263147Afd7233483`](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483), 6 decimals, EIP-2612 permit, EIP-712 domain `tUSD8` / `2` |
| Multicall3 | `0xcA11bde05977b3631167028862bE2a173976CA11` |
| EVM | Shanghai (no `TLOAD`/`TSTORE`/`MCOPY`) |
| Logs | `eth_getLogs` max range 1,000 blocks |
| ERC-8004 | No official registries on Aevum (no code at the canonical addresses; QDay confirmed on Discord) |

## Run the contract tests

Needs [Foundry](https://book.getfoundry.sh/getting-started/installation) and Node 22.

```bash
git clone --recursive https://github.com/TeevincsCrypt/Diviso.git
cd Diviso
make build       # compile + Shanghai opcode check
make test        # unit, fuzz, invariant (no network)
make test-fork   # against the REAL tUSD8 on a local fork of Aevum (read-only)
make gas         # gas at the 50-recipient / 24-payment limits
make lint        # forge fmt --check + forge lint
make slither     # static analysis (needs slither-analyzer and solc 0.8.24)
```

## License and credits

MIT, see [LICENSE](LICENSE). Based on Aevum Starter Kit (MIT, PQA Labs). ERC-8004 registries from
[erc-8004/erc-8004-contracts](https://github.com/erc-8004/erc-8004-contracts). Third-party details in
[NOTICE.md](NOTICE.md).
