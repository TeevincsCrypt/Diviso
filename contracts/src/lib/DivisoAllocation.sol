// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";

/// @title DivisoAllocation
/// @notice Validation and split math shared by DivisoDistributor and DivisoScheduler.
/// @dev The web app mirrors this exactly in app/src/lib/allocation.ts. Change both together.
///      amount_i = floor(total * bps_i / 10_000) for every recipient but the last; the last recipient gets
///      `total - sum(others)`, i.e. its own share plus the rounding remainder. The amounts always sum to `total`.
library DivisoAllocation {
    /// @notice Basis points in 100%.
    uint256 internal constant BPS_DENOMINATOR = 10_000;
    /// @notice Maximum number of recipients per distribution or schedule.
    uint256 internal constant MAX_RECIPIENTS = 50;
    /// @notice Maximum byte length of a name.
    uint256 internal constant MAX_NAME_LENGTH = 64;

    /// @notice The name is empty or longer than 64 bytes.
    error InvalidName();
    /// @notice There are no recipients, or more than MAX_RECIPIENTS.
    error InvalidRecipientCount(uint256 count);
    /// @notice `recipients` and `bps` have different lengths.
    error LengthMismatch(uint256 recipients, uint256 bps);
    /// @notice A recipient is the zero address.
    error ZeroRecipient(uint256 index);
    /// @notice A recipient is the token contract or the Diviso contract itself.
    error ForbiddenRecipient(uint256 index, address recipient);
    /// @notice The same address appears twice.
    error DuplicateRecipient(uint256 index, address recipient);
    /// @notice A share of 0 basis points.
    error ZeroBps(uint256 index);
    /// @notice The basis points do not add up to exactly 10,000.
    error InvalidBpsSum(uint256 sum);
    /// @notice The total amount is zero.
    error ZeroAmount();
    /// @notice The amount is too small: this recipient's share would round down to zero.
    error ShareRoundsToZero(uint256 index);

    /// @notice Reverts unless the split is valid.
    /// @param name Human-readable label, 1 to 64 bytes.
    /// @param recipients 1 to 50 distinct, non-zero addresses, none equal to `token` or `self`.
    /// @param bps Shares in basis points, each > 0, summing to exactly 10,000.
    /// @param token The payment token (forbidden as a recipient: tokens sent to it are lost).
    /// @param self The calling Diviso contract (forbidden as a recipient).
    function validate(
        string calldata name,
        address[] calldata recipients,
        uint16[] calldata bps,
        address token,
        address self
    ) internal pure {
        uint256 nameLength = bytes(name).length;
        if (nameLength == 0 || nameLength > MAX_NAME_LENGTH) revert InvalidName();

        uint256 n = recipients.length;
        if (n == 0 || n > MAX_RECIPIENTS) revert InvalidRecipientCount(n);
        if (bps.length != n) revert LengthMismatch(n, bps.length);

        uint256 sum;
        for (uint256 i; i < n; ++i) {
            address r = recipients[i];
            if (r == address(0)) revert ZeroRecipient(i);
            if (r == token || r == self) revert ForbiddenRecipient(i, r);
            for (uint256 j; j < i; ++j) {
                if (recipients[j] == r) revert DuplicateRecipient(i, r);
            }
            uint256 b = bps[i];
            if (b == 0) revert ZeroBps(i);
            sum += b;
        }
        if (sum != BPS_DENOMINATOR) revert InvalidBpsSum(sum);
    }

    /// @notice Splits `total` by `bps`; the last recipient receives the rounding remainder.
    /// @dev Pure math with no validation, so callers can preview any input. Uses mulDiv: no overflow for any
    ///      uint256 total.
    function amounts(uint256 total, uint16[] calldata bps) internal pure returns (uint256[] memory out) {
        uint256 n = bps.length;
        out = new uint256[](n);
        if (n == 0) return out;
        uint256 allocated = 0;
        for (uint256 i; i < n - 1; ++i) {
            uint256 a = Math.mulDiv(total, bps[i], BPS_DENOMINATOR);
            out[i] = a;
            allocated += a;
        }
        // allocated <= total because the bps of the others sum to < 10,000 in any valid split. For invalid
        // previews (bps sum > 10,000) clamp instead of underflowing.
        out[n - 1] = total > allocated ? total - allocated : 0;
    }

    /// @notice Reverts if the total is zero or any computed share is zero (amount too small to split).
    /// @param total The amount being split.
    /// @param split The output of `amounts(total, bps)`.
    function requirePayable(uint256 total, uint256[] memory split) internal pure {
        if (total == 0) revert ZeroAmount();
        for (uint256 i; i < split.length; ++i) {
            if (split[i] == 0) revert ShareRoundsToZero(i);
        }
    }
}
