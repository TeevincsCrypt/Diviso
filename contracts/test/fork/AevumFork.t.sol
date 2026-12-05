// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {DivisoDistributor} from "../../src/DivisoDistributor.sol";
import {DivisoScheduler} from "../../src/DivisoScheduler.sol";

interface ITUSD8 is IERC20 {
    function DOMAIN_SEPARATOR() external view returns (bytes32);
    function nonces(address) external view returns (uint256);
    function decimals() external view returns (uint8);
}

/// @notice Diviso against the REAL tUSD8 on a local fork of Aevum testnet. `deal` writes balances into the fork
///         only; nothing is broadcast. Run with:
///         forge test --match-path 'test/fork/*' --fork-url https://rpc-test.qday.info --evm-version shanghai
/// @dev Pattern adapted from qday-io/aevum-starter-kit test/fork/AevumFork.t.sol (MIT, PQA Labs).
contract AevumForkTest is Test {
    ITUSD8 internal constant TUSD8 = ITUSD8(0x456569838f1d43009A91ebA4263147Afd7233483);
    bytes32 internal constant PERMIT_TYPEHASH =
        keccak256("Permit(address owner,address spender,uint256 value,uint256 nonce,uint256 deadline)");

    function setUp() public {
        // Skip cleanly when run without --fork-url (plain `forge test`).
        if (block.chainid != 44005) {
            vm.skip(true);
        }
    }

    function _permit(uint256 key, address owner, address spender, uint256 value, uint256 deadline)
        internal
        view
        returns (uint8 v, bytes32 r, bytes32 s)
    {
        bytes32 structHash = keccak256(
            abi.encode(PERMIT_TYPEHASH, owner, spender, value, TUSD8.nonces(owner), deadline)
        );
        return vm.sign(key, keccak256(abi.encodePacked("\x19\x01", TUSD8.DOMAIN_SEPARATOR(), structHash)));
    }

    function _three() internal returns (address[] memory r, uint16[] memory b) {
        // Fresh addresses: short vanity addresses may already hold real testnet tUSD8.
        r = new address[](3);
        (r[0], r[1], r[2]) = (makeAddr("fork-alice"), makeAddr("fork-bob"), makeAddr("fork-carol"));
        b = new uint16[](3);
        (b[0], b[1], b[2]) = (5000, 3000, 2000);
    }

    function test_fork_realTusd8Facts() public view {
        assertEq(block.chainid, 44005);
        assertEq(TUSD8.decimals(), 6);
        bytes32 expected = keccak256(
            abi.encode(
                keccak256(
                    "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
                ),
                keccak256("tUSD8"),
                keccak256("2"),
                uint256(44005),
                address(TUSD8)
            )
        );
        assertEq(TUSD8.DOMAIN_SEPARATOR(), expected);
    }

    function test_fork_distribute_approve() public {
        DivisoDistributor dist = new DivisoDistributor(address(TUSD8));
        address payer = makeAddr("forkPayer");
        deal(address(TUSD8), payer, 10e6);
        (address[] memory r, uint16[] memory b) = _three();

        vm.startPrank(payer);
        TUSD8.approve(address(dist), 3e6);
        dist.distribute("fork approve", r, b, 3e6);
        vm.stopPrank();

        assertEq(TUSD8.balanceOf(r[0]), 1.5e6);
        assertEq(TUSD8.balanceOf(r[1]), 0.9e6);
        assertEq(TUSD8.balanceOf(r[2]), 0.6e6);
        assertEq(TUSD8.balanceOf(address(dist)), 0);
    }

    function test_fork_distribute_permit() public {
        DivisoDistributor dist = new DivisoDistributor(address(TUSD8));
        (address payer, uint256 key) = makeAddrAndKey("forkPermitPayer");
        deal(address(TUSD8), payer, 10e6);
        (address[] memory r, uint16[] memory b) = _three();
        uint256 deadline = block.timestamp + 1 hours;
        (uint8 v, bytes32 rr, bytes32 s) = _permit(key, payer, address(dist), 2e6, deadline);

        vm.prank(payer);
        dist.distributeWithPermit("fork permit", r, b, 2e6, deadline, v, rr, s);
        assertEq(TUSD8.balanceOf(payer), 8e6);
        assertEq(TUSD8.allowance(payer, address(dist)), 0);
    }

    function test_fork_schedule_permit_execute_cancel() public {
        DivisoScheduler sched = new DivisoScheduler(address(TUSD8));
        (address payer, uint256 key) = makeAddrAndKey("forkSchedulePayer");
        deal(address(TUSD8), payer, 10e6);
        (address[] memory r, uint16[] memory b) = _three();
        uint64[] memory due = new uint64[](3);
        for (uint256 i; i < 3; ++i) {
            due[i] = uint64(block.timestamp + 60 + i * 7 days);
        }
        (uint8 v, bytes32 rr, bytes32 s) = _permit(key, payer, address(sched), 3e6, block.timestamp + 1 hours);

        vm.prank(payer);
        uint256 id = sched.createScheduleWithPermit(
            "fork schedule",
            r,
            b,
            1e6,
            due,
            DivisoScheduler.PermitSignature({deadline: block.timestamp + 1 hours, v: v, r: rr, s: s})
        );
        assertEq(TUSD8.balanceOf(address(sched)), 3e6);

        vm.warp(due[0]);
        vm.prank(makeAddr("keeper"));
        sched.execute(id);
        assertEq(TUSD8.balanceOf(r[0]), 0.5e6);

        vm.prank(payer);
        sched.cancel(id);
        assertEq(TUSD8.balanceOf(payer), 9e6);
        assertEq(TUSD8.balanceOf(address(sched)), 0);
    }
}
