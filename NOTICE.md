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

JavaScript dependencies are listed with their licenses once the web app and scripts are added (Phase 2).
