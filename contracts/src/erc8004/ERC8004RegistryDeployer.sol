// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IdentityRegistryUpgradeable} from "./IdentityRegistryUpgradeable.sol";
import {ReputationRegistryUpgradeable} from "./ReputationRegistryUpgradeable.sol";
import {ERC1967Proxy} from "./ERC1967Proxy.sol";
import {RegistryBootstrap} from "./RegistryBootstrap.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";

/// @title ERC8004RegistryDeployer
/// @notice Deploys the upstream ERC-8004 Identity and Reputation registries (unmodified implementations from
///         erc-8004/erc-8004-contracts @ b9e466c) behind ERC-1967 proxies in ONE transaction, then hands proxy
///         ownership to `owner_`. Used on Aevum testnet, where no official ERC-8004 deployment exists.
/// @dev Flow per proxy: proxy -> RegistryBootstrap.initialize(this) -> upgradeToAndCall(realImpl, initialize)
///      -> transferOwnership(owner_). Everything happens in this constructor, so nobody can front-run the
///      initializers. The Validation Registry is intentionally not deployed (still being revised upstream).
contract ERC8004RegistryDeployer {
    /// @notice The Identity Registry proxy (ERC-721 "AgentIdentity", symbol "AGENT").
    address public immutable identityRegistry;
    /// @notice The Reputation Registry proxy, bound to `identityRegistry`.
    address public immutable reputationRegistry;
    /// @notice Upstream IdentityRegistryUpgradeable implementation behind `identityRegistry`.
    address public immutable identityImplementation;
    /// @notice Upstream ReputationRegistryUpgradeable implementation behind `reputationRegistry`.
    address public immutable reputationImplementation;
    /// @notice Owner of both proxies (can upgrade them).
    address public immutable registryOwner;

    event RegistriesDeployed(
        address indexed owner,
        address identityRegistry,
        address reputationRegistry,
        address identityImplementation,
        address reputationImplementation
    );

    error ZeroOwner();

    constructor(address owner_) {
        if (owner_ == address(0)) revert ZeroOwner();

        RegistryBootstrap bootstrap = new RegistryBootstrap();
        IdentityRegistryUpgradeable identityImpl = new IdentityRegistryUpgradeable();
        ReputationRegistryUpgradeable reputationImpl = new ReputationRegistryUpgradeable();

        // Identity Registry
        ERC1967Proxy identityProxy = new ERC1967Proxy(
            address(bootstrap), abi.encodeCall(RegistryBootstrap.initialize, (address(this), address(0)))
        );
        UUPSUpgradeable(address(identityProxy))
            .upgradeToAndCall(
                address(identityImpl), abi.encodeCall(IdentityRegistryUpgradeable.initialize, ())
            );

        // Reputation Registry, pointing at the Identity Registry proxy
        ERC1967Proxy reputationProxy = new ERC1967Proxy(
            address(bootstrap),
            abi.encodeCall(RegistryBootstrap.initialize, (address(this), address(identityProxy)))
        );
        UUPSUpgradeable(address(reputationProxy))
            .upgradeToAndCall(
                address(reputationImpl),
                abi.encodeCall(ReputationRegistryUpgradeable.initialize, (address(identityProxy)))
            );

        OwnableUpgradeable(address(identityProxy)).transferOwnership(owner_);
        OwnableUpgradeable(address(reputationProxy)).transferOwnership(owner_);

        identityRegistry = address(identityProxy);
        reputationRegistry = address(reputationProxy);
        identityImplementation = address(identityImpl);
        reputationImplementation = address(reputationImpl);
        registryOwner = owner_;

        emit RegistriesDeployed(
            owner_,
            address(identityProxy),
            address(reputationProxy),
            address(identityImpl),
            address(reputationImpl)
        );
    }
}
