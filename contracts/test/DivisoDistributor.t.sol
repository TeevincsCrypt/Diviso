// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {console2} from "forge-std/console2.sol";
import {IERC20Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {DivisoBase} from "./Base.t.sol";
import {MockTUSD8} from "./mocks/MockTUSD8.sol";
import {DivisoDistributor} from "../src/DivisoDistributor.sol";
import {DivisoAllocation} from "../src/lib/DivisoAllocation.sol";

contract DivisoDistributorTest is DivisoBase {
    DivisoDistributor internal dist;

    event Distributed(
        uint256 indexed id,
        address indexed payer,
        bytes32 indexed nameHash,
        string name,
        uint256 totalAmount,
        address[] recipients,
        uint16[] bps,
        uint256[] amounts
    );

    function setUp() public {
        _setUpToken();
        dist = new DivisoDistributor(address(token));
        token.mint(payer, 1_000_000e6);
        vm.prank(payer);
        token.approve(address(dist), type(uint256).max);
    }

    function _pay(string memory name, address[] memory r, uint16[] memory b, uint256 total)
        internal
        returns (uint256)
    {
        vm.prank(payer);
        return dist.distribute(name, r, b, total);
    }

    // --------------------------------------------------------------------------------------------- constructor

    function test_constructor_revertsWhenTokenHasNoCode() public {
        vm.expectRevert(abi.encodeWithSelector(DivisoDistributor.TokenHasNoCode.selector, address(0xBEEF)));
        new DivisoDistributor(address(0xBEEF));
    }

    function test_constructor_setsToken() public view {
        assertEq(address(dist.token()), address(token));
        assertEq(dist.MAX_RECIPIENTS(), 50);
    }

    // --------------------------------------------------------------------------------------------- happy path

    function test_distribute_paysEveryoneExactly() public {
        address[] memory r = _recipients(3);
        uint16[] memory b = _bps3(5000, 3000, 2000);
        uint256 id = _pay("November payroll", r, b, 100e6);

        assertEq(id, 1);
        assertEq(token.balanceOf(r[0]), 50e6);
        assertEq(token.balanceOf(r[1]), 30e6);
        assertEq(token.balanceOf(r[2]), 20e6);
        assertEq(token.balanceOf(payer), 1_000_000e6 - 100e6);
        assertEq(token.balanceOf(address(dist)), 0, "distributor never holds funds");
    }

    function test_distribute_emitsEvent() public {
        address[] memory r = _recipients(3);
        uint16[] memory b = _bps3(3333, 3333, 3334);
        uint256[] memory expected = new uint256[](3);
        (expected[0], expected[1], expected[2]) = (33, 33, 34);

        vm.expectEmit(true, true, true, true, address(dist));
        emit Distributed(1, payer, keccak256("Team"), "Team", 100, r, b, expected);
        _pay("Team", r, b, 100);
    }

    function test_distribute_storesRecord() public {
        vm.roll(1234);
        vm.warp(1_700_000_000);
        _pay("A", _recipients(2), _evenBps(2), 10e6);
        _pay("B", _recipients(4), _evenBps(4), 7e6);

        assertEq(dist.distributionCount(), 2);
        DivisoDistributor.Distribution memory d = dist.getDistribution(2);
        assertEq(d.payer, payer);
        assertEq(d.totalAmount, 7e6);
        assertEq(d.blockNumber, 1234);
        assertEq(d.timestamp, 1_700_000_000);
        assertEq(d.recipientCount, 4);

        assertEq(dist.payerDistributionCount(payer), 2);
        uint256[] memory ids = dist.payerDistributionIds(payer, 0, 10);
        assertEq(ids.length, 2);
        assertEq(ids[0], 1);
        assertEq(ids[1], 2);
        assertEq(dist.payerDistributionIds(payer, 1, 1)[0], 2);
        assertEq(dist.payerDistributionIds(payer, 5, 1).length, 0);
        assertEq(
            dist.payerDistributionIds(payer, 1, type(uint256).max).length, 1, "no overflow on huge limit"
        );
    }

    function test_getDistribution_revertsForUnknownId() public {
        vm.expectRevert(abi.encodeWithSelector(DivisoDistributor.UnknownDistribution.selector, 1));
        dist.getDistribution(1);
    }

    // --------------------------------------------------------------------------------------------- remainder math

    function test_remainder_goesToLastRecipient() public {
        address[] memory r = _recipients(3);
        _pay("x", r, _bps3(3333, 3333, 3334), 10);
        // floor(10*0.3333)=3, 3, last = 10-6 = 4
        assertEq(token.balanceOf(r[0]), 3);
        assertEq(token.balanceOf(r[1]), 3);
        assertEq(token.balanceOf(r[2]), 4);
    }

    function test_remainder_examples() public view {
        uint256[] memory a = dist.previewAmounts(1_000_001, _bps3(5000, 2500, 2500));
        assertEq(a[0], 500_000);
        assertEq(a[1], 250_000);
        assertEq(a[2], 250_001);

        a = dist.previewAmounts(7, _evenBps(3)); // 3333,3333,3334
        assertEq(a[0], 2);
        assertEq(a[1], 2);
        assertEq(a[2], 3);
        assertEq(_sum(a), 7);
    }

    function test_previewAmounts_matchesDistribute() public {
        address[] memory r = _recipients(7);
        uint16[] memory b = _randomBps(7, 42);
        uint256[] memory preview = dist.previewAmounts(123_456_789, b);
        _pay("p", r, b, 123_456_789);
        for (uint256 i; i < 7; ++i) {
            assertEq(token.balanceOf(r[i]), preview[i]);
        }
    }

    // --------------------------------------------------------------------------------------------- validation

    function test_revert_emptyName() public {
        vm.expectRevert(DivisoAllocation.InvalidName.selector);
        _pay("", _recipients(2), _evenBps(2), 1e6);
    }

    function test_revert_nameTooLong() public {
        string memory n65 = "12345678901234567890123456789012345678901234567890123456789012345";
        vm.expectRevert(DivisoAllocation.InvalidName.selector);
        _pay(n65, _recipients(2), _evenBps(2), 1e6);
        // 64 bytes is fine
        _pay(
            "1234567890123456789012345678901234567890123456789012345678901234",
            _recipients(2),
            _evenBps(2),
            1e6
        );
    }

    function test_revert_noRecipients() public {
        vm.expectRevert(abi.encodeWithSelector(DivisoAllocation.InvalidRecipientCount.selector, 0));
        _pay("x", new address[](0), new uint16[](0), 1e6);
    }

    function test_revert_tooManyRecipients() public {
        address[] memory r = _recipients(51);
        uint16[] memory b = _evenBps(51);
        vm.expectRevert(abi.encodeWithSelector(DivisoAllocation.InvalidRecipientCount.selector, 51));
        _pay("x", r, b, 100e6);
    }

    function test_revert_lengthMismatch() public {
        vm.expectRevert(abi.encodeWithSelector(DivisoAllocation.LengthMismatch.selector, 3, 2));
        _pay("x", _recipients(3), _evenBps(2), 1e6);
    }

    function test_revert_zeroRecipient() public {
        address[] memory r = _recipients(3);
        r[1] = address(0);
        vm.expectRevert(abi.encodeWithSelector(DivisoAllocation.ZeroRecipient.selector, 1));
        _pay("x", r, _evenBps(3), 1e6);
    }

    function test_revert_recipientIsToken() public {
        address[] memory r = _recipients(3);
        r[2] = address(token);
        vm.expectRevert(
            abi.encodeWithSelector(DivisoAllocation.ForbiddenRecipient.selector, 2, address(token))
        );
        _pay("x", r, _evenBps(3), 1e6);
    }

    function test_revert_recipientIsContract() public {
        address[] memory r = _recipients(3);
        r[0] = address(dist);
        vm.expectRevert(
            abi.encodeWithSelector(DivisoAllocation.ForbiddenRecipient.selector, 0, address(dist))
        );
        _pay("x", r, _evenBps(3), 1e6);
    }

    function test_revert_duplicateRecipient() public {
        address[] memory r = _recipients(4);
        r[3] = r[1];
        vm.expectRevert(abi.encodeWithSelector(DivisoAllocation.DuplicateRecipient.selector, 3, r[1]));
        _pay("x", r, _evenBps(4), 1e6);
    }

    function test_revert_zeroBps() public {
        vm.expectRevert(abi.encodeWithSelector(DivisoAllocation.ZeroBps.selector, 2));
        _pay("x", _recipients(3), _bps3(5000, 5000, 0), 1e6);
    }

    function test_revert_bpsSumTooLow() public {
        vm.expectRevert(abi.encodeWithSelector(DivisoAllocation.InvalidBpsSum.selector, 9999));
        _pay("x", _recipients(3), _bps3(5000, 4000, 999), 1e6);
    }

    function test_revert_bpsSumTooHigh() public {
        vm.expectRevert(abi.encodeWithSelector(DivisoAllocation.InvalidBpsSum.selector, 10_001));
        _pay("x", _recipients(3), _bps3(5000, 4000, 1001), 1e6);
    }

    function test_revert_zeroAmount() public {
        vm.expectRevert(DivisoAllocation.ZeroAmount.selector);
        _pay("x", _recipients(3), _evenBps(3), 0);
    }

    function test_revert_shareRoundsToZero() public {
        // 2 units split 3 ways: floor(2 * 0.3333) = 0 for the first recipient
        vm.expectRevert(abi.encodeWithSelector(DivisoAllocation.ShareRoundsToZero.selector, 0));
        _pay("x", _recipients(3), _evenBps(3), 2);
    }

    function test_revert_insufficientAllowance() public {
        address other = makeAddr("other");
        token.mint(other, 10e6);
        vm.prank(other);
        token.approve(address(dist), 5e6);
        vm.expectRevert(
            // transfers run per recipient: the first takes the whole 5e6 allowance, the second fails
            abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, address(dist), 0, 5e6)
        );
        vm.prank(other);
        dist.distribute("x", _recipients(2), _evenBps(2), 10e6);
    }

    function test_revert_insufficientBalance_nobodyPaid() public {
        address poor = makeAddr("poor");
        token.mint(poor, 5e6);
        vm.prank(poor);
        token.approve(address(dist), 10e6);
        address[] memory r = _recipients(2);
        vm.expectRevert();
        vm.prank(poor);
        dist.distribute("x", r, _evenBps(2), 10e6);
        assertEq(token.balanceOf(r[0]), 0, "atomic: first recipient not paid either");
        assertEq(token.balanceOf(poor), 5e6);
    }

    /// @dev Documented USDC-style risk: one blocklisted recipient makes the whole distribution revert.
    function test_blocklistedRecipient_revertsWholeDistribution() public {
        address[] memory r = _recipients(3);
        token.blacklist(r[2], true);
        vm.expectRevert(abi.encodeWithSelector(MockTUSD8.Blacklisted.selector, r[2]));
        _pay("x", r, _evenBps(3), 9e6);
        assertEq(token.balanceOf(r[0]), 0);
        assertEq(dist.distributionCount(), 0);
    }

    // --------------------------------------------------------------------------------------------- permit

    function _permitPayer() internal returns (address p, uint256 key) {
        (p, key) = makeAddrAndKey("permitPayer");
        token.mint(p, 100e6);
    }

    function test_permit_oneSignatureOneTx() public {
        (address p, uint256 key) = _permitPayer();
        uint256 deadline = block.timestamp + 1 hours;
        (uint8 v, bytes32 r, bytes32 s) = _signPermit(key, p, address(dist), 30e6, deadline);
        address[] memory rec = _recipients(3);

        vm.prank(p);
        dist.distributeWithPermit("permit", rec, _evenBps(3), 30e6, deadline, v, r, s);

        assertEq(token.balanceOf(rec[0]), 9_999_000);
        assertEq(token.balanceOf(rec[2]), 10_002_000);
        assertEq(token.allowance(p, address(dist)), 0, "exact allowance fully used");
        assertEq(token.balanceOf(address(dist)), 0);
    }

    function test_permit_frontRunDoesNotBlock() public {
        (address p, uint256 key) = _permitPayer();
        uint256 deadline = block.timestamp + 1 hours;
        (uint8 v, bytes32 r, bytes32 s) = _signPermit(key, p, address(dist), 30e6, deadline);

        // Attacker copies the signature from the mempool and submits the permit first.
        vm.prank(makeAddr("attacker"));
        token.permit(p, address(dist), 30e6, deadline, v, r, s);

        // The payer's transaction still goes through: permit fails, allowance already covers the total.
        vm.prank(p);
        dist.distributeWithPermit("permit", _recipients(3), _evenBps(3), 30e6, deadline, v, r, s);
        assertEq(token.balanceOf(p), 70e6);
    }

    function test_permit_expiredRevertsWithoutAllowance() public {
        (address p, uint256 key) = _permitPayer();
        uint256 deadline = block.timestamp + 1 hours;
        (uint8 v, bytes32 r, bytes32 s) = _signPermit(key, p, address(dist), 30e6, deadline);
        vm.warp(deadline + 1);

        vm.expectRevert(
            abi.encodeWithSelector(DivisoDistributor.PermitFailedAndInsufficientAllowance.selector, 0, 30e6)
        );
        vm.prank(p);
        dist.distributeWithPermit("permit", _recipients(3), _evenBps(3), 30e6, deadline, v, r, s);
    }

    function test_permit_wrongSignerRevertsWithoutAllowance() public {
        (address p,) = _permitPayer();
        (, uint256 otherKey) = makeAddrAndKey("someoneElse");
        uint256 deadline = block.timestamp + 1 hours;
        (uint8 v, bytes32 r, bytes32 s) = _signPermit(otherKey, p, address(dist), 30e6, deadline);
        vm.expectRevert(
            abi.encodeWithSelector(DivisoDistributor.PermitFailedAndInsufficientAllowance.selector, 0, 30e6)
        );
        vm.prank(p);
        dist.distributeWithPermit("permit", _recipients(3), _evenBps(3), 30e6, deadline, v, r, s);
    }

    // --------------------------------------------------------------------------------------------- limits & gas

    function test_gas_maxRecipients() public {
        address[] memory r = _recipients(50);
        uint16[] memory b = _evenBps(50);
        vm.prank(payer);
        uint256 g = gasleft();
        dist.distribute("Max recipients payroll run", r, b, 50_000e6);
        uint256 used = g - gasleft();
        console2.log("distribute, 50 recipients, gas:", used);
        assertLt(used, 30_000_000 / 4, "fits comfortably in an Aevum block (30M gas)");
        for (uint256 i; i < 50; ++i) {
            assertEq(token.balanceOf(r[i]), 1000e6);
        }
    }

    function test_gas_threeRecipients() public {
        address[] memory r = _recipients(3);
        uint16[] memory b = _evenBps(3);
        vm.prank(payer);
        uint256 g = gasleft();
        dist.distribute("Three people", r, b, 300e6);
        console2.log("distribute, 3 recipients, gas:", g - gasleft());
    }

    // --------------------------------------------------------------------------------------------- fuzz

    /// @dev For any valid split and amount: amounts sum to the total, each non-last recipient gets exactly its
    ///      floor share, and the last gets its share plus a remainder smaller than the number of recipients.
    function testFuzz_previewAmounts_sumAndBounds(uint8 nSeed, uint256 seed, uint96 total) public view {
        uint256 n = bound(nSeed, 1, 50);
        uint16[] memory b = _randomBps(n, seed);
        uint256[] memory a = dist.previewAmounts(total, b);

        assertEq(_sum(a), total, "amounts sum to total");
        for (uint256 i; i < n; ++i) {
            uint256 share = (uint256(total) * b[i]) / 10_000;
            if (i + 1 < n) {
                assertEq(a[i], share);
            } else {
                assertGe(a[i], share);
                assertLt(a[i] - share, n, "remainder < n");
            }
        }
    }

    function testFuzz_distribute_balancesAndZeroCustody(uint8 nSeed, uint256 seed, uint96 total) public {
        uint256 n = bound(nSeed, 1, 50);
        total = uint96(bound(total, 10_000, type(uint96).max));
        uint16[] memory b = _randomBps(n, seed);
        address[] memory r = _recipients(n);
        token.mint(payer, total);
        uint256 before = token.balanceOf(payer);

        _pay("fuzz", r, b, total);

        uint256 paid;
        for (uint256 i; i < n; ++i) {
            paid += token.balanceOf(r[i]);
        }
        assertEq(paid, total);
        assertEq(before - token.balanceOf(payer), total);
        assertEq(token.balanceOf(address(dist)), 0);
    }

    function testFuzz_randomBpsHelperIsValid(uint8 nSeed, uint256 seed) public pure {
        uint256 n = bound(nSeed, 1, 50);
        uint16[] memory b = _randomBps(n, seed);
        uint256 s;
        for (uint256 i; i < n; ++i) {
            assertGt(b[i], 0);
            s += b[i];
        }
        assertEq(s, 10_000);
    }
}
