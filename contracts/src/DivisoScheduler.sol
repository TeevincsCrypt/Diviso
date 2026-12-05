// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {DivisoAllocation} from "./lib/DivisoAllocation.sol";

/// @title DivisoScheduler
/// @notice Escrowed scheduled and recurring split payments. The payer deposits every payment up front; each
///         payment is released on or after its due time by anyone calling `execute` (normally the Diviso Keeper
///         agent, but any address works as a backup). The payer can cancel at any time and get back the deposit
///         for the payments not yet made.
/// @dev No owner, no admin, no fees, not upgradeable.
///      Cancel/execute race: `execute` is permissionless. Once a payment is due, a pending `cancel` and an
///      `execute` can land in either order; whichever is mined first wins. A due payment may therefore still be
///      paid even if the payer sent `cancel` at the same moment. This is by design: due means owed.
///      Known USDC-style risk: if a recipient is blocklisted by the token, `execute` reverts for that schedule
///      until the payer cancels it (the refund goes to the payer, so funds are never stuck unless the payer is
///      blocklisted too).
contract DivisoScheduler is ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice Who released a payment, and when.
    struct Execution {
        address executor;
        uint64 blockNumber;
        uint32 timestamp;
    }

    /// @notice Everything the app needs about one schedule, in one call.
    struct ScheduleView {
        uint256 id;
        address payer;
        string name;
        address[] recipients;
        uint16[] bps;
        uint256 amountPerPayment;
        uint64[] dueTimes;
        uint256 paidCount;
        bool cancelled;
        uint64 createdBlock;
        uint32 createdAt;
        Execution[] executions;
        uint256 remainingDeposit;
        uint256 nextDueTime;
        bool due;
        uint256[] amounts;
    }

    struct Schedule {
        address payer;
        uint96 amountPerPayment;
        uint64 createdBlock;
        uint32 createdAt;
        uint16 paidCount;
        bool cancelled;
        string name;
        address[] recipients;
        uint16[] bps;
        uint64[] dueTimes;
        Execution[] executions;
    }

    /// @notice An EIP-2612 permit signature (grouped to keep `createScheduleWithPermit` within the stack limit).
    struct PermitSignature {
        uint256 deadline;
        uint8 v;
        bytes32 r;
        bytes32 s;
    }

    /// @notice Maximum recipients per schedule.
    uint256 public constant MAX_RECIPIENTS = DivisoAllocation.MAX_RECIPIENTS;
    /// @notice Maximum payments per schedule.
    uint256 public constant MAX_PAYMENTS = 24;

    /// @notice The ERC-20 token held in escrow and paid out (tUSD8).
    IERC20 public immutable token;

    uint256 private _scheduleCount;
    mapping(uint256 id => Schedule) private _schedules;
    mapping(address payer => uint256[]) private _payerScheduleIds;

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

    /// @notice The token address has no code.
    error TokenHasNoCode(address token);
    /// @notice No schedule with this id.
    error UnknownSchedule(uint256 id);
    /// @notice There are no due times, or more than MAX_PAYMENTS.
    error InvalidPaymentCount(uint256 count);
    /// @notice The first due time is in the past.
    error DueTimeInPast(uint64 dueTime, uint256 nowTimestamp);
    /// @notice Due times are not strictly increasing.
    error DueTimesNotIncreasing(uint256 index);
    /// @notice The schedule was cancelled.
    error ScheduleIsCancelled(uint256 id);
    /// @notice Every payment of the schedule has been made.
    error ScheduleIsComplete(uint256 id);
    /// @notice The next payment is not due yet.
    error PaymentNotDue(uint256 id, uint64 dueTime);
    /// @notice Only the payer can cancel.
    error NotPayer(address caller, address payer);
    /// @notice The permit failed and the existing allowance does not cover the deposit.
    error PermitFailedAndInsufficientAllowance(uint256 allowance, uint256 required);
    /// @notice The token delivered a different amount than requested (fee-on-transfer tokens are unsupported).
    error UnexpectedBalanceChange(uint256 expected, uint256 received);

    /// @param token_ The payment token. Must be a deployed contract.
    constructor(address token_) {
        if (token_.code.length == 0) revert TokenHasNoCode(token_);
        token = IERC20(token_);
    }

    // ------------------------------------------------------------------------------------------------------------
    // Create
    // ------------------------------------------------------------------------------------------------------------

    /// @notice Creates a schedule and pulls the full deposit (`amountPerPayment * dueTimes.length`) from the caller.
    /// @param name Label, 1 to 64 bytes (e.g. "Design team retainer").
    /// @param recipients 1 to 50 distinct addresses.
    /// @param bps Shares in basis points, each > 0, summing to 10,000.
    /// @param amountPerPayment Amount released at each due time, in token units.
    /// @param dueTimes 1 to 24 unix timestamps, strictly increasing, the first not in the past.
    /// @return id The new schedule id (starts at 1).
    function createSchedule(
        string calldata name,
        address[] calldata recipients,
        uint16[] calldata bps,
        uint96 amountPerPayment,
        uint64[] calldata dueTimes
    ) external nonReentrant returns (uint256 id) {
        return _create(name, recipients, bps, amountPerPayment, dueTimes);
    }

    /// @notice Same as `createSchedule`, with an EIP-2612 permit for the exact deposit signed by the caller.
    /// @param sig The permit (owner = caller, spender = this contract, value = amountPerPayment * dueTimes.length).
    /// @dev If `permit` reverts (e.g. front-run) the call continues when the allowance already covers the deposit.
    function createScheduleWithPermit(
        string calldata name,
        address[] calldata recipients,
        uint16[] calldata bps,
        uint96 amountPerPayment,
        uint64[] calldata dueTimes,
        PermitSignature calldata sig
    ) external nonReentrant returns (uint256 id) {
        uint256 deposit = uint256(amountPerPayment) * dueTimes.length;
        try IERC20Permit(address(token))
            .permit(msg.sender, address(this), deposit, sig.deadline, sig.v, sig.r, sig.s) {}
        catch {
            uint256 allowance = token.allowance(msg.sender, address(this));
            if (allowance < deposit) revert PermitFailedAndInsufficientAllowance(allowance, deposit);
        }
        return _create(name, recipients, bps, amountPerPayment, dueTimes);
    }

    // ------------------------------------------------------------------------------------------------------------
    // Execute / cancel
    // ------------------------------------------------------------------------------------------------------------

    /// @notice Releases the next due payment of schedule `id`. Anyone can call it; one payment per call.
    /// @dev Reverts if the schedule is unknown, cancelled, complete, or its next payment is not due yet.
    function execute(uint256 id) external nonReentrant {
        Schedule storage s = _schedules[id];
        if (s.payer == address(0)) revert UnknownSchedule(id);
        if (s.cancelled) revert ScheduleIsCancelled(id);
        uint256 index = s.paidCount;
        if (index >= s.dueTimes.length) revert ScheduleIsComplete(id);
        uint64 dueTime = s.dueTimes[index];
        // Due times are wall-clock by design; a few seconds of validator drift is irrelevant at this granularity.
        // forge-lint: disable-next-line(block-timestamp)
        if (block.timestamp < dueTime) revert PaymentNotDue(id, dueTime);

        uint256[] memory amounts = _amounts(s.amountPerPayment, s.bps);

        // casting to 'uint16' is safe because index + 1 <= dueTimes.length <= MAX_PAYMENTS (24)
        // forge-lint: disable-next-line(unsafe-typecast)
        s.paidCount = uint16(index + 1);
        s.executions
            .push(
                Execution({
                    executor: msg.sender,
                    blockNumber: uint64(block.number),
                    timestamp: uint32(block.timestamp)
                })
            );
        emit ScheduledPaymentExecuted(id, msg.sender, index, dueTime, amounts);

        IERC20 t = token;
        address[] storage recipients = s.recipients;
        for (uint256 i; i < amounts.length; ++i) {
            t.safeTransfer(recipients[i], amounts[i]);
        }
    }

    /// @notice Cancels schedule `id` and refunds the deposit for every unpaid payment to the payer.
    /// @dev Only the payer. Payments already made are final. Payments that are due but not yet executed are
    ///      refunded too, unless an `execute` is mined first (see the contract-level note on the race).
    function cancel(uint256 id) external nonReentrant {
        Schedule storage s = _schedules[id];
        address payer = s.payer;
        if (payer == address(0)) revert UnknownSchedule(id);
        if (msg.sender != payer) revert NotPayer(msg.sender, payer);
        if (s.cancelled) revert ScheduleIsCancelled(id);
        uint256 unpaid = s.dueTimes.length - s.paidCount;
        if (unpaid == 0) revert ScheduleIsComplete(id);

        uint256 refund = uint256(s.amountPerPayment) * unpaid;
        s.cancelled = true;
        emit ScheduleCancelled(id, refund);

        token.safeTransfer(payer, refund);
    }

    // ------------------------------------------------------------------------------------------------------------
    // Views
    // ------------------------------------------------------------------------------------------------------------

    /// @notice Number of schedules so far. Ids run from 1 to this value.
    function scheduleCount() external view returns (uint256) {
        return _scheduleCount;
    }

    /// @notice Everything about schedule `id` in one struct.
    function getSchedule(uint256 id) external view returns (ScheduleView memory v) {
        Schedule storage s = _schedules[id];
        if (s.payer == address(0)) revert UnknownSchedule(id);
        v.id = id;
        v.payer = s.payer;
        v.name = s.name;
        v.recipients = s.recipients;
        v.bps = s.bps;
        v.amountPerPayment = s.amountPerPayment;
        v.dueTimes = s.dueTimes;
        v.paidCount = s.paidCount;
        v.cancelled = s.cancelled;
        v.createdBlock = s.createdBlock;
        v.createdAt = s.createdAt;
        v.executions = s.executions;
        v.remainingDeposit = _remaining(s);
        v.nextDueTime = _nextDueTime(s);
        v.due = _isDue(s);
        v.amounts = _amounts(s.amountPerPayment, s.bps);
    }

    /// @notice True when `execute(id)` would release a payment now.
    function isDue(uint256 id) external view returns (bool) {
        return _isDue(_schedules[id]);
    }

    /// @notice Due time of the next unpaid payment, or 0 if the schedule is unknown, cancelled or complete.
    function nextDueTime(uint256 id) external view returns (uint256) {
        return _nextDueTime(_schedules[id]);
    }

    /// @notice Tokens still held in escrow for schedule `id` (0 once cancelled or complete).
    function remainingDeposit(uint256 id) external view returns (uint256) {
        return _remaining(_schedules[id]);
    }

    /// @notice Number of schedules created by `payer`.
    function payerScheduleCount(address payer) external view returns (uint256) {
        return _payerScheduleIds[payer].length;
    }

    /// @notice A page of `payer`'s schedule ids, oldest first.
    function payerScheduleIds(address payer, uint256 offset, uint256 limit)
        external
        view
        returns (uint256[] memory ids)
    {
        uint256[] storage all = _payerScheduleIds[payer];
        uint256 len = all.length;
        if (offset >= len) return new uint256[](0);
        uint256 end = limit > len - offset ? len : offset + limit;
        ids = new uint256[](end - offset);
        for (uint256 i; i < ids.length; ++i) {
            ids[i] = all[offset + i];
        }
    }

    /// @notice The exact amounts each payment releases, with the same math as DivisoDistributor.
    function previewAmounts(uint256 amountPerPayment, uint16[] calldata bps)
        external
        pure
        returns (uint256[] memory)
    {
        return DivisoAllocation.amounts(amountPerPayment, bps);
    }

    // ------------------------------------------------------------------------------------------------------------
    // Internal
    // ------------------------------------------------------------------------------------------------------------

    function _create(
        string calldata name,
        address[] calldata recipients,
        uint16[] calldata bps,
        uint96 amountPerPayment,
        uint64[] calldata dueTimes
    ) private returns (uint256 id) {
        DivisoAllocation.validate(name, recipients, bps, address(token), address(this));
        DivisoAllocation.requirePayable(amountPerPayment, DivisoAllocation.amounts(amountPerPayment, bps));
        _validateDueTimes(dueTimes);

        id = ++_scheduleCount;
        Schedule storage s = _schedules[id];
        s.payer = msg.sender;
        s.amountPerPayment = amountPerPayment;
        s.createdBlock = uint64(block.number);
        s.createdAt = uint32(block.timestamp);
        s.name = name;
        s.recipients = recipients;
        s.bps = bps;
        s.dueTimes = dueTimes;
        _payerScheduleIds[msg.sender].push(id);

        emit ScheduleCreated(id, msg.sender, name, recipients, bps, amountPerPayment, dueTimes);

        uint256 deposit = uint256(amountPerPayment) * dueTimes.length;
        IERC20 t = token;
        uint256 before = t.balanceOf(address(this));
        t.safeTransferFrom(msg.sender, address(this), deposit);
        uint256 received = t.balanceOf(address(this)) - before;
        if (received != deposit) revert UnexpectedBalanceChange(deposit, received);
    }

    function _validateDueTimes(uint64[] calldata dueTimes) private view {
        uint256 n = dueTimes.length;
        if (n == 0 || n > MAX_PAYMENTS) revert InvalidPaymentCount(n);
        // forge-lint: disable-next-line(block-timestamp)
        if (dueTimes[0] < block.timestamp) revert DueTimeInPast(dueTimes[0], block.timestamp);
        for (uint256 i = 1; i < n; ++i) {
            if (dueTimes[i] <= dueTimes[i - 1]) revert DueTimesNotIncreasing(i);
        }
    }

    function _amounts(uint256 total, uint16[] storage bps) private view returns (uint256[] memory out) {
        // Same math as DivisoAllocation.amounts, reading bps from storage.
        uint256 n = bps.length;
        out = new uint256[](n);
        uint256 allocated = 0;
        for (uint256 i; i + 1 < n; ++i) {
            uint256 a = (total * bps[i]) / DivisoAllocation.BPS_DENOMINATOR; // total < 2^96: no overflow
            out[i] = a;
            allocated += a;
        }
        if (n > 0) out[n - 1] = total - allocated;
    }

    function _isDue(Schedule storage s) private view returns (bool) {
        if (s.payer == address(0) || s.cancelled) return false;
        uint256 index = s.paidCount;
        // forge-lint: disable-next-line(block-timestamp)
        return index < s.dueTimes.length && block.timestamp >= s.dueTimes[index];
    }

    function _nextDueTime(Schedule storage s) private view returns (uint256) {
        if (s.payer == address(0) || s.cancelled) return 0;
        uint256 index = s.paidCount;
        return index < s.dueTimes.length ? s.dueTimes[index] : 0;
    }

    function _remaining(Schedule storage s) private view returns (uint256) {
        if (s.cancelled) return 0;
        return uint256(s.amountPerPayment) * (s.dueTimes.length - s.paidCount);
    }
}
