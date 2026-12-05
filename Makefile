# Diviso: common commands. Run `make help`.
AEVUM_RPC  ?= https://rpc-test.qday.info
FORK_CHAIN ?= 440050
FORK_PORT  ?= 8555
LINT_SRC   := src/DivisoDistributor.sol src/DivisoScheduler.sol src/lib src/erc8004/RegistryBootstrap.sol src/erc8004/ERC8004RegistryDeployer.sol

.PHONY: help build test test-fork gas lint fmt slither check anvil fork

help: ## List commands
	@grep -E '^[a-z-]+:.*##' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-12s %s\n", $$1, $$2}'

build: ## Compile contracts and check they are Shanghai-safe
	cd contracts && forge build --sizes
	node tools/check-shanghai.mjs contracts/out

test: ## Unit, fuzz and invariant tests (no network)
	cd contracts && forge test

test-fork: ## Tests against the REAL tUSD8 on a local fork of Aevum (read-only, nothing is sent)
	cd contracts && forge test --match-path 'test/fork/*' --fork-url $(AEVUM_RPC) --evm-version shanghai -vv

gas: ## Gas report + measured gas for the 50-recipient / 24-payment limits
	cd contracts && forge test --match-test 'test_gas_' -vv | grep 'gas:'
	cd contracts && forge test --gas-report --match-path 'test/Diviso*'

lint: ## forge fmt --check + forge lint on Diviso's own sources
	cd contracts && forge fmt --check && forge lint $(LINT_SRC)

slither: ## Static analysis (needs slither-analyzer + solc 0.8.24)
	./tools/slither.sh

check: build lint test ## Everything CI runs for contracts

anvil: ## Empty local chain (31337) with Aevum's EVM rules
	anvil --hardfork shanghai

fork: ## Local copy of Aevum testnet on 127.0.0.1:8555 (chain 440050)
	anvil --fork-url $(AEVUM_RPC) --hardfork shanghai --chain-id $(FORK_CHAIN) --port $(FORK_PORT)
