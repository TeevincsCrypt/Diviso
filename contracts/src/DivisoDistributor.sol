// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Permit} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Permit.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {DivisoAllocation} from "./lib/DivisoAllocation.sol";

/// @title DivisoDistributor
/// @notice Pay up to 50 people in one atomic transaction. Funds move straight from the payer to each recipient
///         with `transferFrom`; this contract never holds tokens. Either everyone is paid or the whole
///         transaction reverts.
/// @dev No owner, no admin, no fees, not upgradeable. Built for USDC-style tokens (tUSD8 on QDay Aevum testnet).
///      Known USDC-style risk: if the token blocklists any recipient (or the payer), the whole distribution
///      reverts. Remove that recipient and retry.
contract DivisoDistributor is ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice Minimal on-chain record of a distribution, so apps can read history without scanning logs.
    /// @param payer Address the tokens came from.
    /// @param totalAmount Total paid, in token units.
    /// @param blockNumber Block of the distribution (fetch its `Distributed` event from this one block).
    /// @param timestamp Block timestamp of the distribution.
    /// @param recipientCount Number of recipients.
    struct Distribution {
        address payer;
        uint64 blockNumber;
        uint32 timestamp;
        uint16 recipientCount;
        uint256 totalAmount;
    }

    /// @notice Maximum recipients per distribution.
    uint256 public constant MAX_RECIPIENTS = DivisoAllocation.MAX_RECIPIENTS;

    /// @notice The ERC-20 token this distributor pays in (tUSD8).
    IERC20 public immutable token;

    uint256 private _distributionCount;
    mapping(uint256 id => Distribution) private _distributions;
    mapping(address payer => uint256[]) private _payerDistributionIds;

    /// @notice Emitted once per distribution with the full breakdown.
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

    /// @notice The token address has no code.
    error TokenHasNoCode(address token);
    /// @notice The permit failed and the existing allowance does not cover the total.
    error PermitFailedAndInsufficientAllowance(uint256 allowance, uint256 required);
    /// @notice No distribution with this id.
    error UnknownDistribution(uint256 id);

    /// @param token_ The payment token. Must be a deployed contract.
    constructor(address token_) {
        if (token_.code.length == 0) revert TokenHasNoCode(token_);
        token = IERC20(token_);
    }

    // ------------------------------------------------------------------------------------------------------------
    // Pay
    // ------------------------------------------------------------------------------------------------------------

    /// @notice Pays `totalAmount` split by `bps` to `recipients`, pulled from the caller.
    /// @dev The caller must have approved at least `totalAmount` to this contract.
    /// @param name Label for the payout, 1 to 64 bytes (e.g. "November payroll").
    /// @param recipients 1 to 50 distinct addresses.
    /// @param bps Shares in basis points (1 = 0.01%), each > 0, summing to 10,000.
    /// @param totalAmount Total to pay, in token units (tUSD8 has 6 decimals).
    /// @return id The new distribution id (starts at 1).
    function distribute(
        string calldata name,
        address[] calldata recipients,
        uint16[] calldata bps,
        uint256 totalAmount
    ) external nonReentrant returns (uint256 id) {
        return _distribute(name, recipients, bps, totalAmount);
    }

    /// @notice Same as `distribute`, but first sets the allowance with an EIP-2612 permit signed by the caller,
    ///         so the payer needs one signature and one transaction.
    /// @dev If `permit` reverts (for example because someone front-ran the same signature) the call continues
    ///      as long as the allowance already covers `totalAmount`.
    function distributeWithPermit(
        string calldata name,
        address[] calldata recipients,
        uint16[] calldata bps,
        uint256 totalAmount,
        uint256 deadline,
        uint8 v,
        bytes32 r,
        bytes32 s
    ) external nonReentrant returns (uint256 id) {
        _permit(totalAmount, deadline, v, r, s);
        return _distribute(name, recipients, bps, totalAmount);
    }

    // ------------------------------------------------------------------------------------------------------------
    // Views
    // ------------------------------------------------------------------------------------------------------------

    /// @notice Number of distributions so far. Ids run from 1 to this value.
    function distributionCount() external view returns (uint256) {
        return _distributionCount;
    }

    /// @notice The stored record of distribution `id`.
    function getDistribution(uint256 id) external view returns (Distribution memory) {
        Distribution memory d = _distributions[id];
        if (d.payer == address(0)) revert UnknownDistribution(id);
        return d;
    }

    /// @notice Number of distributions made by `payer`.
    function payerDistributionCount(address payer) external view returns (uint256) {
        return _payerDistributionIds[payer].length;
    }

    /// @notice A page of `payer`'s distribution ids, oldest first.
    function payerDistributionIds(address payer, uint256 offset, uint256 limit)
        external
        view
        returns (uint256[] memory ids)
    {
        return _page(_payerDistributionIds[payer], offset, limit);
    }

    /// @notice The exact amounts `distribute` would pay, with the same math (last recipient gets the remainder).
    function previewAmounts(uint256 totalAmount, uint16[] calldata bps)
        external
        pure
        returns (uint256[] memory)
    {
        return DivisoAllocation.amounts(totalAmount, bps);
    }

    // ------------------------------------------------------------------------------------------------------------
    // Internal
    // ------------------------------------------------------------------------------------------------------------

    function _distribute(
        string calldata name,
        address[] calldata recipients,
        uint16[] calldata bps,
        uint256 totalAmount
    ) private returns (uint256 id) {
        DivisoAllocation.validate(name, recipients, bps, address(token), address(this));
        uint256[] memory amounts = DivisoAllocation.amounts(totalAmount, bps);
        DivisoAllocation.requirePayable(totalAmount, amounts);

        id = ++_distributionCount;
        _distributions[id] = Distribution({
            payer: msg.sender,
            blockNumber: uint64(block.number),
            timestamp: uint32(block.timestamp),
            recipientCount: uint16(recipients.length),
            totalAmount: totalAmount
        });
        _payerDistributionIds[msg.sender].push(id);

        emit Distributed(id, msg.sender, keccak256(bytes(name)), name, totalAmount, recipients, bps, amounts);

        IERC20 t = token;
        for (uint256 i; i < recipients.length; ++i) {
            t.safeTransferFrom(msg.sender, recipients[i], amounts[i]);
        }
    }

    function _permit(uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s) private {
        try IERC20Permit(address(token)).permit(msg.sender, address(this), value, deadline, v, r, s) {}
        catch {
            uint256 allowance = token.allowance(msg.sender, address(this));
            if (allowance < value) revert PermitFailedAndInsufficientAllowance(allowance, value);
        }
    }

    function _page(uint256[] storage all, uint256 offset, uint256 limit)
        private
        view
        returns (uint256[] memory ids)
    {
        uint256 len = all.length;
        if (offset >= len) return new uint256[](0);
        uint256 end = limit > len - offset ? len : offset + limit;
        ids = new uint256[](end - offset);
        for (uint256 i; i < ids.length; ++i) {
            ids[i] = all[offset + i];
        }
    }
}
