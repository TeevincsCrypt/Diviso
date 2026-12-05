// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {DivisoDistributor} from "../src/DivisoDistributor.sol";
import {DivisoScheduler} from "../src/DivisoScheduler.sol";

/// @notice Deploys DivisoDistributor and DivisoScheduler for tUSD8.
/// Aevum testnet (legacy tx, encrypted keystore, never a raw key on the command line):
///   forge script script/Deploy.s.sol --rpc-url aevum --account <keystore> --broadcast --legacy
/// Local fork of Aevum (make fork):
///   forge script script/Deploy.s.sol --rpc-url fork --unlocked --sender <addr> --broadcast --legacy
contract Deploy is Script {
    address internal constant TUSD8 = 0x456569838f1d43009A91ebA4263147Afd7233483;

    function run() external returns (DivisoDistributor dist, DivisoScheduler sched) {
        address token = vm.envOr("TOKEN", TUSD8);
        require(
            block.chainid == 44005 || block.chainid == 440050 || block.chainid == 31337, "unexpected chain"
        );
        vm.startBroadcast();
        dist = new DivisoDistributor(token);
        sched = new DivisoScheduler(token);
        vm.stopBroadcast();
        console2.log("VITE_DIVISO_DISTRIBUTOR_ADDRESS=%s", address(dist));
        console2.log("VITE_DIVISO_SCHEDULER_ADDRESS=%s", address(sched));
        console2.log("deploy block (approx.): %s", block.number);
    }
}
