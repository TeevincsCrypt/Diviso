// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

// Adapted from erc-8004/erc-8004-contracts, contracts/MinimalUUPS.sol (commit b9e466c, SPDX MIT).
// The only change: the owner is a constructor-free `initialize` argument instead of the ERC-8004 team's
// hardcoded address, so a chain without the official deployment (Aevum testnet) can run its own instance.
// The real registry implementations (IdentityRegistryUpgradeable, ReputationRegistryUpgradeable) are
// byte-for-byte upstream; this placeholder only exists for the first block of the proxy's life.

import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";

/// @title RegistryBootstrap
/// @notice Version-1 placeholder implementation for the ERC-8004 registry proxies. It sets the proxy owner and
///         the identity registry address (storage slot 0, as upstream) so the owner can then upgrade to the real
///         implementation and call its `reinitializer(2) onlyOwner` initializer.
contract RegistryBootstrap is OwnableUpgradeable, UUPSUpgradeable {
    /// @dev Identity registry address at slot 0, the same slot the upstream implementations read.
    address private _identityRegistry;

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /// @notice Initializes the proxy with its owner. Called atomically from the proxy constructor.
    function initialize(address owner_, address identityRegistry_) public initializer {
        __Ownable_init(owner_);
        __UUPSUpgradeable_init();
        _identityRegistry = identityRegistry_;
    }

    function _authorizeUpgrade(address) internal override onlyOwner {}

    function getVersion() external pure returns (string memory) {
        return "0.0.1-bootstrap";
    }
}
