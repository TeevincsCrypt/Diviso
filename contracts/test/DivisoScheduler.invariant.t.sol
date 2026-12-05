// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {MockTUSD8} from "./mocks/MockTUSD8.sol";
import {DivisoScheduler} from "../src/DivisoScheduler.sol";
import {DivisoDistributor} from "../src/DivisoDistributor.sol";

/// @notice Drives random create / execute / cancel / time jumps from several payers.
contract SchedulerHandler is Test {
    DivisoScheduler public immutable sched;
    DivisoDistributor public immutable dist;
    MockTUSD8 public immutable token;
    address[] public payers;

    uint256 public ghostDeposited;
    uint256 public ghostPaidOut;
    uint256 public ghostRefunded;
    uint256 public executes;
    uint256 public cancels;
    uint256 public distributions;

    constructor(DivisoScheduler s, DivisoDistributor d, MockTUSD8 t) {
        sched = s;
        dist = d;
        token = t;
        for (uint256 i; i < 3; ++i) {
            address p = address(uint160(0xA000 + i));
            payers.push(p);
            t.mint(p, type(uint128).max);
            vm.startPrank(p);
            t.approve(address(s), type(uint256).max);
            t.approve(address(d), type(uint256).max);
            vm.stopPrank();
        }
    }

    function create(uint256 payerSeed, uint256 nSeed, uint256 paySeed, uint96 amount, uint32 gap) external {
        address p = payers[payerSeed % payers.length];
        uint256 n = bound(nSeed, 1, 6);
        uint256 payments = bound(paySeed, 1, 6);
        amount = uint96(bound(amount, 10_000, 1e15));
        uint64 step = uint64(bound(gap, 1, 30 days));

        address[] memory r = new address[](n);
        uint16[] memory b = new uint16[](n);
        uint256 each = 10_000 / n;
        for (uint256 i; i < n; ++i) {
            r[i] = address(uint160(0xB000 + i));
            b[i] = uint16(each);
        }
        b[n - 1] = uint16(10_000 - each * (n - 1));
        uint64[] memory d = new uint64[](payments);
        for (uint256 i; i < payments; ++i) {
            d[i] = uint64(block.timestamp) + step * uint64(i);
        }

        vm.prank(p);
        sched.createSchedule("inv", r, b, amount, d);
        ghostDeposited += uint256(amount) * payments;
    }

    function execute(uint256 idSeed) external {
        uint256 count = sched.scheduleCount();
        if (count == 0) return;
        uint256 id = bound(idSeed, 1, count);
        if (!sched.isDue(id)) return;
        uint256 before = sched.remainingDeposit(id);
        vm.prank(address(uint160(0xC0FFEE + idSeed % 5)));
        sched.execute(id);
        ghostPaidOut += before - sched.remainingDeposit(id);
        ++executes;
    }

    function cancel(uint256 idSeed) external {
        uint256 count = sched.scheduleCount();
        if (count == 0) return;
        uint256 id = bound(idSeed, 1, count);
        DivisoScheduler.ScheduleView memory v = sched.getSchedule(id);
        if (v.cancelled || v.paidCount == v.dueTimes.length) return;
        uint256 refund = sched.remainingDeposit(id);
        vm.prank(v.payer);
        sched.cancel(id);
        ghostRefunded += refund;
        ++cancels;
    }

    function distribute(uint256 payerSeed, uint96 amount) external {
        address p = payers[payerSeed % payers.length];
        amount = uint96(bound(amount, 10_000, 1e15));
        address[] memory r = new address[](2);
        (r[0], r[1]) = (address(0xD001), address(0xD002));
        uint16[] memory b = new uint16[](2);
        (b[0], b[1]) = (6000, 4000);
        vm.prank(p);
        dist.distribute("inv", r, b, amount);
        ++distributions;
    }

    function warp(uint32 secs) external {
        vm.warp(block.timestamp + bound(secs, 1, 45 days));
    }
}

contract DivisoSchedulerInvariantTest is Test {
    SchedulerHandler internal handler;
    DivisoScheduler internal sched;
    DivisoDistributor internal dist;
    MockTUSD8 internal token;

    function setUp() public {
        vm.warp(1_800_000_000);
        token = new MockTUSD8();
        sched = new DivisoScheduler(address(token));
        dist = new DivisoDistributor(address(token));
        handler = new SchedulerHandler(sched, dist, token);
        targetContract(address(handler));
    }

    /// @notice The scheduler's token balance equals the sum of every schedule's remaining deposit.
    function invariant_balanceEqualsSumOfRemainingDeposits() public view {
        uint256 sum;
        uint256 count = sched.scheduleCount();
        for (uint256 id = 1; id <= count; ++id) {
            sum += sched.remainingDeposit(id);
        }
        assertEq(token.balanceOf(address(sched)), sum);
    }

    /// @notice Money in = money out + money still escrowed.
    function invariant_conservation() public view {
        assertEq(
            handler.ghostDeposited(),
            handler.ghostPaidOut() + handler.ghostRefunded() + token.balanceOf(address(sched))
        );
    }

    /// @notice DivisoDistributor never holds tokens between transactions.
    function invariant_distributorHoldsNothing() public view {
        assertEq(token.balanceOf(address(dist)), 0);
    }

    function afterInvariant() external view {
        // Make sure the campaign actually exercised the interesting paths.
        assertGt(sched.scheduleCount(), 0, "no schedules created");
    }
}
