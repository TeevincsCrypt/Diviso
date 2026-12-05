// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {console2} from "forge-std/console2.sol";
import {DivisoBase} from "./Base.t.sol";
import {MockTUSD8, MockFeeToken} from "./mocks/MockTUSD8.sol";
import {DivisoScheduler} from "../src/DivisoScheduler.sol";
import {DivisoAllocation} from "../src/lib/DivisoAllocation.sol";

contract DivisoSchedulerTest is DivisoBase {
    DivisoScheduler internal sched;
    uint64 internal constant T0 = 1_800_000_000;
    uint64 internal constant WEEK = 7 days;

    event ScheduleCreated(
        uint256 indexed id,
        address indexed payer,
        string name,
        address[] recipients,
        uint16[] bps,
        uint96 amountPerPayment,
        uint64[] dueTimes
    );
    event ScheduledPaymentExecuted(
        uint256 indexed id, address indexed executor, uint256 index, uint64 dueTime, uint256[] amounts
    );
    event ScheduleCancelled(uint256 indexed id, uint256 refund);

    function setUp() public {
        vm.warp(T0);
        _setUpToken();
        sched = new DivisoScheduler(address(token));
        token.mint(payer, 1_000_000e6);
        vm.prank(payer);
        token.approve(address(sched), type(uint256).max);
    }

    function _weekly(uint256 n, uint64 start) internal pure returns (uint64[] memory d) {
        d = new uint64[](n);
        for (uint256 i; i < n; ++i) {
            d[i] = start + uint64(i) * WEEK;
        }
    }

    function _create(address[] memory r, uint16[] memory b, uint96 amount, uint64[] memory due)
        internal
        returns (uint256 id)
    {
        vm.prank(payer);
        id = sched.createSchedule("Retainer", r, b, amount, due);
    }

    function _default() internal returns (uint256 id, address[] memory r) {
        r = _recipients(3);
        id = _create(r, _bps3(5000, 3000, 2000), 100e6, _weekly(3, T0 + 1 hours));
    }

    // --------------------------------------------------------------------------------------------- constructor

    function test_constructor_revertsWhenTokenHasNoCode() public {
        vm.expectRevert(abi.encodeWithSelector(DivisoScheduler.TokenHasNoCode.selector, address(0xBEEF)));
        new DivisoScheduler(address(0xBEEF));
    }

    function test_constants() public view {
        assertEq(sched.MAX_RECIPIENTS(), 50);
        assertEq(sched.MAX_PAYMENTS(), 24);
        assertEq(address(sched.token()), address(token));
    }

    // --------------------------------------------------------------------------------------------- create

    function test_create_pullsFullDepositAndStores() public {
        vm.roll(777);
        (uint256 id, address[] memory r) = _default();
        assertEq(id, 1);
        assertEq(sched.scheduleCount(), 1);
        assertEq(token.balanceOf(address(sched)), 300e6);
        assertEq(token.balanceOf(payer), 1_000_000e6 - 300e6);

        DivisoScheduler.ScheduleView memory v = sched.getSchedule(id);
        assertEq(v.id, 1);
        assertEq(v.payer, payer);
        assertEq(v.name, "Retainer");
        assertEq(v.recipients.length, 3);
        assertEq(v.recipients[2], r[2]);
        assertEq(v.bps[0], 5000);
        assertEq(v.amountPerPayment, 100e6);
        assertEq(v.dueTimes.length, 3);
        assertEq(v.dueTimes[1], T0 + 1 hours + WEEK);
        assertEq(v.paidCount, 0);
        assertFalse(v.cancelled);
        assertEq(v.createdBlock, 777);
        assertEq(v.createdAt, T0);
        assertEq(v.executions.length, 0);
        assertEq(v.remainingDeposit, 300e6);
        assertEq(v.nextDueTime, T0 + 1 hours);
        assertFalse(v.due);
        assertEq(v.amounts[0], 50e6);
        assertEq(v.amounts[2], 20e6);

        assertEq(sched.payerScheduleCount(payer), 1);
        assertEq(sched.payerScheduleIds(payer, 0, 10)[0], 1);
        assertEq(sched.payerScheduleIds(payer, 0, type(uint256).max).length, 1);
        assertEq(sched.payerScheduleIds(payer, 3, 10).length, 0);
    }

    function test_create_emitsEvent() public {
        address[] memory r = _recipients(2);
        uint16[] memory b = _evenBps(2);
        uint64[] memory d = _weekly(2, T0);
        vm.expectEmit(true, true, false, true, address(sched));
        emit ScheduleCreated(1, payer, "Retainer", r, b, 5e6, d);
        _create(r, b, 5e6, d);
    }

    function test_create_dueNowIsAllowed() public {
        uint256 id = _create(_recipients(2), _evenBps(2), 5e6, _weekly(1, T0));
        assertTrue(sched.isDue(id));
    }

    function test_getSchedule_unknownReverts() public {
        vm.expectRevert(abi.encodeWithSelector(DivisoScheduler.UnknownSchedule.selector, 9));
        sched.getSchedule(9);
    }

    // --------------------------------------------------------------------------------------------- create validation

    function test_revert_noDueTimes() public {
        vm.expectRevert(abi.encodeWithSelector(DivisoScheduler.InvalidPaymentCount.selector, 0));
        _create(_recipients(2), _evenBps(2), 5e6, new uint64[](0));
    }

    function test_revert_tooManyPayments() public {
        vm.expectRevert(abi.encodeWithSelector(DivisoScheduler.InvalidPaymentCount.selector, 25));
        _create(_recipients(2), _evenBps(2), 5e6, _weekly(25, T0 + 1));
    }

    function test_revert_firstDueInPast() public {
        vm.expectRevert(abi.encodeWithSelector(DivisoScheduler.DueTimeInPast.selector, T0 - 1, T0));
        _create(_recipients(2), _evenBps(2), 5e6, _weekly(2, T0 - 1));
    }

    function test_revert_dueTimesNotIncreasing() public {
        uint64[] memory d = _weekly(3, T0 + 1);
        d[2] = d[1];
        vm.expectRevert(abi.encodeWithSelector(DivisoScheduler.DueTimesNotIncreasing.selector, 2));
        _create(_recipients(2), _evenBps(2), 5e6, d);
    }

    function test_revert_dueTimesDecreasing() public {
        uint64[] memory d = _weekly(3, T0 + 100);
        d[1] = d[0] - 1;
        vm.expectRevert(abi.encodeWithSelector(DivisoScheduler.DueTimesNotIncreasing.selector, 1));
        _create(_recipients(2), _evenBps(2), 5e6, d);
    }

    function test_revert_zeroAmountPerPayment() public {
        vm.expectRevert(DivisoAllocation.ZeroAmount.selector);
        _create(_recipients(2), _evenBps(2), 0, _weekly(2, T0 + 1));
    }

    function test_revert_shareRoundsToZero() public {
        vm.expectRevert(abi.encodeWithSelector(DivisoAllocation.ShareRoundsToZero.selector, 0));
        _create(_recipients(3), _evenBps(3), 2, _weekly(2, T0 + 1));
    }

    function test_revert_sharedValidation() public {
        address[] memory r = _recipients(3);
        r[2] = r[0];
        vm.expectRevert(abi.encodeWithSelector(DivisoAllocation.DuplicateRecipient.selector, 2, r[0]));
        _create(r, _evenBps(3), 5e6, _weekly(2, T0 + 1));

        r = _recipients(3);
        r[1] = address(sched);
        vm.expectRevert(
            abi.encodeWithSelector(DivisoAllocation.ForbiddenRecipient.selector, 1, address(sched))
        );
        _create(r, _evenBps(3), 5e6, _weekly(2, T0 + 1));

        vm.expectRevert(abi.encodeWithSelector(DivisoAllocation.InvalidBpsSum.selector, 9000));
        _create(_recipients(3), _bps3(3000, 3000, 3000), 5e6, _weekly(2, T0 + 1));

        vm.expectRevert(DivisoAllocation.InvalidName.selector);
        vm.prank(payer);
        sched.createSchedule("", _recipients(2), _evenBps(2), 5e6, _weekly(2, T0 + 1));

        vm.expectRevert(abi.encodeWithSelector(DivisoAllocation.InvalidRecipientCount.selector, 51));
        _create(_recipients(51), _evenBps(51), 5e6, _weekly(2, T0 + 1));
    }

    function test_revert_feeOnTransferToken() public {
        MockFeeToken fee = new MockFeeToken();
        DivisoScheduler s2 = new DivisoScheduler(address(fee));
        fee.mint(payer, 100e6);
        vm.startPrank(payer);
        fee.approve(address(s2), 100e6);
        vm.expectRevert(
            abi.encodeWithSelector(DivisoScheduler.UnexpectedBalanceChange.selector, 20e6, 19.8e6)
        );
        s2.createSchedule("fee", _recipients(2), _evenBps(2), 10e6, _weekly(2, T0 + 1));
        vm.stopPrank();
    }

    // --------------------------------------------------------------------------------------------- execute

    function test_execute_notDueReverts() public {
        (uint256 id,) = _default();
        vm.expectRevert(abi.encodeWithSelector(DivisoScheduler.PaymentNotDue.selector, id, T0 + 1 hours));
        sched.execute(id);
        vm.warp(T0 + 1 hours - 1);
        vm.expectRevert(abi.encodeWithSelector(DivisoScheduler.PaymentNotDue.selector, id, T0 + 1 hours));
        sched.execute(id);
    }

    function test_execute_unknownReverts() public {
        vm.expectRevert(abi.encodeWithSelector(DivisoScheduler.UnknownSchedule.selector, 5));
        sched.execute(5);
    }

    function test_execute_lifecycle_eachPaymentThenComplete() public {
        (uint256 id, address[] memory r) = _default();
        address keeper = makeAddr("keeper");
        uint64[] memory d = sched.getSchedule(id).dueTimes;

        for (uint256 k; k < 3; ++k) {
            vm.warp(d[k]);
            vm.roll(100 + k);
            assertTrue(sched.isDue(id));
            uint256[] memory amounts = new uint256[](3);
            (amounts[0], amounts[1], amounts[2]) = (50e6, 30e6, 20e6);
            vm.expectEmit(true, true, false, true, address(sched));
            emit ScheduledPaymentExecuted(id, keeper, k, d[k], amounts);
            vm.prank(keeper);
            sched.execute(id);

            assertEq(token.balanceOf(r[0]), 50e6 * (k + 1));
            assertEq(token.balanceOf(r[2]), 20e6 * (k + 1));
            assertEq(sched.remainingDeposit(id), 100e6 * (2 - k));
            assertEq(token.balanceOf(address(sched)), 100e6 * (2 - k));
            assertFalse(sched.isDue(id), "one payment per call");
        }

        DivisoScheduler.ScheduleView memory v = sched.getSchedule(id);
        assertEq(v.paidCount, 3);
        assertEq(v.nextDueTime, 0);
        assertEq(v.executions.length, 3);
        assertEq(v.executions[1].executor, keeper);
        assertEq(v.executions[1].blockNumber, 101);
        assertEq(v.executions[1].timestamp, d[1]);

        vm.warp(d[2] + 365 days);
        vm.expectRevert(abi.encodeWithSelector(DivisoScheduler.ScheduleIsComplete.selector, id));
        sched.execute(id);
    }

    function test_execute_doubleExecuteSameDueReverts() public {
        (uint256 id,) = _default();
        vm.warp(T0 + 1 hours);
        sched.execute(id);
        vm.expectRevert(
            abi.encodeWithSelector(DivisoScheduler.PaymentNotDue.selector, id, T0 + 1 hours + WEEK)
        );
        sched.execute(id);
    }

    function test_execute_catchUpAfterDowntime() public {
        (uint256 id, address[] memory r) = _default();
        vm.warp(T0 + 1 hours + 2 * WEEK); // all three due
        sched.execute(id);
        assertTrue(sched.isDue(id), "next missed payment is still due");
        sched.execute(id);
        sched.execute(id);
        assertEq(token.balanceOf(r[1]), 90e6);
        assertFalse(sched.isDue(id));
    }

    function test_execute_isPermissionless() public {
        (uint256 id, address[] memory r) = _default();
        vm.warp(T0 + 1 hours);
        address stranger = address(0xD00D);
        vm.prank(stranger);
        sched.execute(id);
        assertEq(token.balanceOf(r[0]), 50e6);
        assertEq(token.balanceOf(stranger), 0, "executor gets nothing");
        assertEq(sched.getSchedule(id).executions[0].executor, stranger);
    }

    function test_execute_cancelledReverts() public {
        (uint256 id,) = _default();
        vm.prank(payer);
        sched.cancel(id);
        vm.warp(T0 + 1 hours);
        vm.expectRevert(abi.encodeWithSelector(DivisoScheduler.ScheduleIsCancelled.selector, id));
        sched.execute(id);
        assertFalse(sched.isDue(id));
        assertEq(sched.nextDueTime(id), 0);
    }

    function test_execute_blocklistedRecipientBlocksUntilCancel() public {
        (uint256 id, address[] memory r) = _default();
        token.blacklist(r[1], true);
        vm.warp(T0 + 1 hours);
        vm.expectRevert(abi.encodeWithSelector(MockTUSD8.Blacklisted.selector, r[1]));
        sched.execute(id);
        // payer recovers everything
        vm.prank(payer);
        sched.cancel(id);
        assertEq(token.balanceOf(payer), 1_000_000e6);
        assertEq(token.balanceOf(address(sched)), 0);
    }

    function test_views_unknownId() public view {
        assertFalse(sched.isDue(42));
        assertEq(sched.nextDueTime(42), 0);
        assertEq(sched.remainingDeposit(42), 0);
    }

    // --------------------------------------------------------------------------------------------- cancel

    function test_cancel_refundsUnpaidRemainder() public {
        (uint256 id,) = _default();
        vm.warp(T0 + 1 hours);
        sched.execute(id); // 1 of 3 paid

        vm.expectEmit(true, false, false, true, address(sched));
        emit ScheduleCancelled(id, 200e6);
        vm.prank(payer);
        sched.cancel(id);

        assertEq(token.balanceOf(payer), 1_000_000e6 - 100e6);
        assertEq(token.balanceOf(address(sched)), 0);
        assertEq(sched.remainingDeposit(id), 0);
        assertTrue(sched.getSchedule(id).cancelled);
    }

    function test_cancel_beforeAnyPayment_refundsAll() public {
        (uint256 id,) = _default();
        vm.prank(payer);
        sched.cancel(id);
        assertEq(token.balanceOf(payer), 1_000_000e6);
    }

    function test_cancel_whenDue_refundsDuePaymentToo() public {
        // Race documented in the contract: if cancel is mined before execute, the due payment is refunded.
        (uint256 id, address[] memory r) = _default();
        vm.warp(T0 + 1 hours + WEEK); // two payments due
        vm.prank(payer);
        sched.cancel(id);
        assertEq(token.balanceOf(payer), 1_000_000e6);
        assertEq(token.balanceOf(r[0]), 0);
    }

    function test_cancel_byNonPayerReverts() public {
        (uint256 id,) = _default();
        address eve = makeAddr("eve");
        vm.expectRevert(abi.encodeWithSelector(DivisoScheduler.NotPayer.selector, eve, payer));
        vm.prank(eve);
        sched.cancel(id);
    }

    function test_cancel_twiceReverts() public {
        (uint256 id,) = _default();
        vm.startPrank(payer);
        sched.cancel(id);
        vm.expectRevert(abi.encodeWithSelector(DivisoScheduler.ScheduleIsCancelled.selector, id));
        sched.cancel(id);
        vm.stopPrank();
    }

    function test_cancel_afterCompleteReverts() public {
        (uint256 id,) = _default();
        vm.warp(T0 + 1 hours + 2 * WEEK);
        sched.execute(id);
        sched.execute(id);
        sched.execute(id);
        vm.expectRevert(abi.encodeWithSelector(DivisoScheduler.ScheduleIsComplete.selector, id));
        vm.prank(payer);
        sched.cancel(id);
    }

    function test_cancel_unknownReverts() public {
        vm.expectRevert(abi.encodeWithSelector(DivisoScheduler.UnknownSchedule.selector, 3));
        sched.cancel(3);
    }

    // --------------------------------------------------------------------------------------------- permit

    function _sig(uint256 key, address owner, uint256 value, uint256 deadline)
        internal
        view
        returns (DivisoScheduler.PermitSignature memory p)
    {
        (uint8 v, bytes32 r, bytes32 s) = _signPermit(key, owner, address(sched), value, deadline);
        p = DivisoScheduler.PermitSignature({deadline: deadline, v: v, r: r, s: s});
    }

    function test_permit_createWithPermit() public {
        (address p, uint256 key) = makeAddrAndKey("permitPayer");
        token.mint(p, 100e6);
        DivisoScheduler.PermitSignature memory sig = _sig(key, p, 60e6, T0 + 1 hours);
        vm.prank(p);
        uint256 id = sched.createScheduleWithPermit(
            "Permit", _recipients(2), _evenBps(2), 20e6, _weekly(3, T0 + 1), sig
        );
        assertEq(sched.remainingDeposit(id), 60e6);
        assertEq(token.allowance(p, address(sched)), 0);
    }

    function test_permit_frontRunDoesNotBlock() public {
        (address p, uint256 key) = makeAddrAndKey("permitPayer");
        token.mint(p, 100e6);
        DivisoScheduler.PermitSignature memory sig = _sig(key, p, 60e6, T0 + 1 hours);
        token.permit(p, address(sched), 60e6, sig.deadline, sig.v, sig.r, sig.s); // front-run
        vm.prank(p);
        sched.createScheduleWithPermit("Permit", _recipients(2), _evenBps(2), 20e6, _weekly(3, T0 + 1), sig);
        assertEq(token.balanceOf(p), 40e6);
    }

    function test_permit_expiredReverts() public {
        (address p, uint256 key) = makeAddrAndKey("permitPayer");
        token.mint(p, 100e6);
        DivisoScheduler.PermitSignature memory sig = _sig(key, p, 60e6, T0 + 10);
        vm.warp(T0 + 11);
        vm.expectRevert(
            abi.encodeWithSelector(DivisoScheduler.PermitFailedAndInsufficientAllowance.selector, 0, 60e6)
        );
        vm.prank(p);
        sched.createScheduleWithPermit("Permit", _recipients(2), _evenBps(2), 20e6, _weekly(3, T0 + 20), sig);
    }

    function test_permit_wrongAmountReverts() public {
        // A permit for less than the full deposit is useless: the signed value must equal the deposit.
        (address p, uint256 key) = makeAddrAndKey("permitPayer");
        token.mint(p, 100e6);
        DivisoScheduler.PermitSignature memory sig = _sig(key, p, 20e6, T0 + 1 hours);
        vm.expectRevert(
            abi.encodeWithSelector(DivisoScheduler.PermitFailedAndInsufficientAllowance.selector, 0, 60e6)
        );
        vm.prank(p);
        sched.createScheduleWithPermit("Permit", _recipients(2), _evenBps(2), 20e6, _weekly(3, T0 + 1), sig);
    }

    // --------------------------------------------------------------------------------------------- limits & gas

    function test_gas_maxRecipientsAndPayments() public {
        address[] memory r = _recipients(50);
        uint16[] memory b = _evenBps(50);
        uint64[] memory d = _weekly(24, T0 + 1);
        token.mint(payer, 24 * 50_000e6);

        vm.prank(payer);
        uint256 g = gasleft();
        uint256 id = sched.createSchedule("Max schedule: 50 people x 24 payments", r, b, 50_000e6, d);
        uint256 createGas = g - gasleft();

        vm.warp(d[0]);
        g = gasleft();
        sched.execute(id);
        uint256 execGas = g - gasleft();

        g = gasleft();
        sched.getSchedule(id);
        uint256 viewGas = g - gasleft();

        vm.prank(payer);
        g = gasleft();
        sched.cancel(id);
        uint256 cancelGas = g - gasleft();

        console2.log("createSchedule, 50 recipients x 24 payments, gas:", createGas);
        console2.log("execute, 50 recipients, gas:", execGas);
        console2.log("getSchedule (eth_call), 50 x 24, gas:", viewGas);
        console2.log("cancel, gas:", cancelGas);
        assertLt(createGas, 15_000_000, "create fits in half an Aevum block");
        assertLt(execGas, 5_000_000);
        assertLt(viewGas, 10_000_000);
        assertEq(token.balanceOf(r[0]), 1000e6);
    }

    function test_gas_typical() public {
        vm.prank(payer);
        uint256 g = gasleft();
        uint256 id = sched.createSchedule("Typical", _recipients(3), _evenBps(3), 300e6, _weekly(4, T0 + 1));
        console2.log("createSchedule, 3 recipients x 4 payments, gas:", g - gasleft());
        vm.warp(T0 + 1);
        g = gasleft();
        sched.execute(id);
        console2.log("execute, 3 recipients, gas:", g - gasleft());
    }

    // --------------------------------------------------------------------------------------------- fuzz

    function testFuzz_fullLifecycle_paysExactlyAndEmptiesEscrow(
        uint8 nSeed,
        uint8 paySeed,
        uint256 bpsSeed,
        uint96 amount
    ) public {
        uint256 n = bound(nSeed, 1, 50);
        uint256 payments = bound(paySeed, 1, 24);
        amount = uint96(bound(amount, 10_000, type(uint96).max / 24));
        uint16[] memory b = _randomBps(n, bpsSeed);
        address[] memory r = _recipients(n);
        uint256 deposit = uint256(amount) * payments;
        token.mint(payer, deposit);

        uint256 id = _create(r, b, amount, _weekly(payments, T0 + 1));
        uint256[] memory per = sched.previewAmounts(amount, b);
        assertEq(_sum(per), amount);

        vm.warp(T0 + 1 + uint64(payments) * WEEK);
        for (uint256 k; k < payments; ++k) {
            sched.execute(id);
        }
        for (uint256 i; i < n; ++i) {
            assertEq(token.balanceOf(r[i]), per[i] * payments);
        }
        assertEq(token.balanceOf(address(sched)), 0);
        assertEq(sched.remainingDeposit(id), 0);
    }

    function testFuzz_cancelRefundMath(uint8 paySeed, uint8 paidSeed, uint96 amount) public {
        uint256 payments = bound(paySeed, 1, 24);
        uint256 paid = bound(paidSeed, 0, payments - 1);
        amount = uint96(bound(amount, 10_000, type(uint96).max / 24));
        token.mint(payer, uint256(amount) * payments);
        uint256 before = token.balanceOf(payer);

        uint256 id = _create(_recipients(2), _evenBps(2), amount, _weekly(payments, T0 + 1));
        vm.warp(T0 + 1 + uint64(paid) * WEEK);
        for (uint256 k; k < paid; ++k) {
            sched.execute(id);
        }
        vm.prank(payer);
        sched.cancel(id);
        assertEq(
            before - token.balanceOf(payer), uint256(amount) * paid, "payer lost exactly the paid payments"
        );
        assertEq(token.balanceOf(address(sched)), 0);
    }
}
