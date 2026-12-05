# Third-party notices

Diviso is MIT licensed (see [LICENSE](LICENSE)). It builds on the projects below.

## Code copied or adapted into this repository

| What | From | License | Notes |
|---|---|---|---|
| `contracts/src/erc8004/IdentityRegistryUpgradeable.sol`, `ReputationRegistryUpgradeable.sol`, `ERC1967Proxy.sol` | [erc-8004/erc-8004-contracts](https://github.com/erc-8004/erc-8004-contracts) @ `b9e466c` | SPDX `MIT` in each file | **Unmodified** (byte-identical; SHA-256 prefixes `18c8ca8c…`, `9063eba1…`, `d70ae577…`). The upstream repo is inconsistent about its license: file headers say MIT, the README says CC0, `package.json` says ISC. We keep the MIT file headers. |
| `contracts/src/erc8004/RegistryBootstrap.sol` | Adapted from `contracts/MinimalUUPS.sol` in the same repo | MIT | Owner is an `initialize` argument instead of the ERC-8004 team's hardcoded address. |
| `tools/check-shanghai.mjs` | [qday-io/aevum-starter-kit](https://github.com/qday-io/aevum-starter-kit) @ `e87bcff` | MIT, © 2026 PQA Labs | Extended with reachability analysis and an evmVersion check. |
| Fork-test pattern in `contracts/test/fork/AevumFork.t.sol` | aevum-starter-kit `contracts/test/fork/AevumFork.t.sol` | MIT, © 2026 PQA Labs | |

Based on Aevum Starter Kit (MIT, PQA Labs).

## Solidity libraries (`contracts/lib`, git submodules, each keeps its own LICENSE)

| Project | Version | License |
|---|---|---|
| forge-std | v1.9.6 | MIT or Apache-2.0 |
| OpenZeppelin Contracts | v5.4.0 | MIT |
| OpenZeppelin Contracts Upgradeable | v5.4.0 | MIT |

## JavaScript dependencies (installed by pnpm / bun, not copied into the repo)

| Project | Used in | License |
|---|---|---|
| React, React DOM | app | MIT |
| React Router | app | MIT |
| wagmi, viem | app, scripts | MIT |
| RainbowKit | app | MIT |
| TanStack Query | app | MIT |
| Vite, @vitejs/plugin-react, Vitest | app (build/test) | MIT |
| Tailwind CSS | app | MIT |
| Inter font (@fontsource-variable/inter) | app | SIL Open Font License 1.1 |
| Manrope font (@fontsource-variable/manrope) | app | SIL Open Font License 1.1 |
| TypeScript, ESLint, typescript-eslint | app, scripts (dev) | Apache-2.0 / MIT |
| Playwright | local E2E only (preinstalled, not a dependency) | Apache-2.0 |

The `getLogsNewestFirst` helper in `app/src/lib/logs.ts` is based on `getLogsChunked` from the Aevum Starter Kit
(MIT, PQA Labs). The Aevum chain values in `app/src/lib/chain.ts` come from the starter kit's `chain.ts` and were
re-checked against the live RPC.
