// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {DivisoBase} from "./Base.t.sol";
import {DivisoDistributor} from "../src/DivisoDistributor.sol";

/// @notice Writes split vectors computed by the CONTRACT to app/src/lib/__fixtures__/allocation-vectors.txt so the
///         app's TypeScript math (app/src/lib/allocation.ts) is tested against the real thing.
///         Only runs with GEN_VECTORS=1:  GEN_VECTORS=1 forge test --match-contract AllocationVectors
contract AllocationVectorsTest is DivisoBase {
    function test_writeVectors() public {
        if (!vm.envOr("GEN_VECTORS", false)) {
            vm.skip(true);
        }
        _setUpToken();
        DivisoDistributor dist = new DivisoDistributor(address(token));
        string memory path = "../app/src/lib/__fixtures__/allocation-vectors.txt";
        vm.writeFile(path, "# total;bps,...;amounts,... computed by DivisoDistributor.previewAmounts\n");
        for (uint256 k; k < 300; ++k) {
            uint256 seed = uint256(keccak256(abi.encode("diviso-vectors", k)));
            uint256 n = 1 + (seed % 50);
            uint256 total;
            if (k % 3 == 0) total = 1 + (seed >> 8) % 1_000; // tiny totals: lots of rounding
            else if (k % 3 == 1) total = 1 + (seed >> 8) % 1_000_000_000_000; // up to 1M tUSD8
            else total = (seed >> 8) % type(uint96).max; // up to 2^96
            uint16[] memory b = _randomBps(n, seed);
            uint256[] memory a = dist.previewAmounts(total, b);
            string memory line = string.concat(vm.toString(total), ";");
            for (uint256 i; i < n; ++i) {
                line = string.concat(line, vm.toString(uint256(b[i])), i + 1 < n ? "," : ";");
            }
            for (uint256 i; i < n; ++i) {
                line = string.concat(line, vm.toString(a[i]), i + 1 < n ? "," : "");
            }
            vm.writeLine(path, line);
        }
    }
}
