// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {ERC8004RegistryDeployer} from "../src/erc8004/ERC8004RegistryDeployer.sol";

/// @notice Deploys the upstream ERC-8004 Identity + Reputation registries in one transaction.
///   REGISTRY_OWNER=<your wallet> forge script script/DeployERC8004.s.sol --rpc-url aevum --account <ks> --broadcast --legacy
contract DeployERC8004 is Script {
    function run() external returns (ERC8004RegistryDeployer d) {
        address owner = vm.envAddress("REGISTRY_OWNER");
        require(
            block.chainid == 44005 || block.chainid == 440050 || block.chainid == 31337, "unexpected chain"
        );
        vm.startBroadcast();
        d = new ERC8004RegistryDeployer(owner);
        vm.stopBroadcast();
        console2.log("VITE_ERC8004_IDENTITY=%s", d.identityRegistry());
        console2.log("VITE_ERC8004_REPUTATION=%s", d.reputationRegistry());
    }
}
