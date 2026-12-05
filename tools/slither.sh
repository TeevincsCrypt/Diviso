#!/usr/bin/env bash
# Runs Slither on each contract with solc directly.
# (Slither 0.11.6 cannot parse the upstream ERC-8004 ERC1967Proxy.sol `import ... as OZProxy` alias when it
#  compiles the whole Foundry project, so we analyse file by file.)
# Needs: pip install slither-analyzer solc-select && solc-select install 0.8.24 && solc-select use 0.8.24
set -uo pipefail
cd "$(dirname "$0")/../contracts"
REMAPS="@openzeppelin/contracts/=lib/openzeppelin-contracts/contracts/ @openzeppelin/contracts-upgradeable/=lib/openzeppelin-contracts-upgradeable/contracts/"
status=0
for f in src/DivisoDistributor.sol src/DivisoScheduler.sol src/erc8004/RegistryBootstrap.sol \
         src/erc8004/IdentityRegistryUpgradeable.sol src/erc8004/ReputationRegistryUpgradeable.sol; do
  extra=""
  case "$f" in src/erc8004/Identity*|src/erc8004/Reputation*) extra="--via-ir --optimize" ;; esac
  echo "=== $f"
  slither "$f" --compile-force-framework solc --solc-remaps "$REMAPS" --solc-args "--evm-version shanghai $extra" --filter-paths 'lib/' \
    --exclude-informational || true
done
# Gate: no Medium/High findings in Diviso's own contracts.
for f in src/DivisoDistributor.sol src/DivisoScheduler.sol; do
  if ! slither "$f" --compile-force-framework solc --solc-remaps "$REMAPS" --solc-args "--evm-version shanghai" --filter-paths 'lib/' \
      --exclude-informational --exclude-low --fail-medium >/dev/null 2>&1; then
    echo "✗ Medium/High Slither finding in $f"; status=1
  fi
done
[ $status -eq 0 ] && echo "✓ No Medium/High findings in DivisoDistributor / DivisoScheduler"
exit $status
