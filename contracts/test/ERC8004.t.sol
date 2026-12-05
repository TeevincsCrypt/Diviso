// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test, console2} from "forge-std/Test.sol";
import {ERC8004RegistryDeployer} from "../src/erc8004/ERC8004RegistryDeployer.sol";
import {IdentityRegistryUpgradeable} from "../src/erc8004/IdentityRegistryUpgradeable.sol";
import {ReputationRegistryUpgradeable} from "../src/erc8004/ReputationRegistryUpgradeable.sol";
import {RegistryBootstrap} from "../src/erc8004/RegistryBootstrap.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";

/// @notice The ERC-8004 registries deployed the way Diviso deploys them on Aevum, and the keeper agent flow.
contract ERC8004Test is Test {
    bytes32 internal constant IMPLEMENTATION_SLOT =
        0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc;

    ERC8004RegistryDeployer internal deployer;
    IdentityRegistryUpgradeable internal identity;
    ReputationRegistryUpgradeable internal reputation;
    address internal owner = makeAddr("registryOwner");
    address internal keeper = makeAddr("keeper");
    address internal payer = makeAddr("payer");

    string internal constant URI = "https://diviso.example/agents/diviso-keeper.json";

    function setUp() public {
        uint256 g = gasleft();
        deployer = new ERC8004RegistryDeployer(owner);
        console2.log("ERC8004RegistryDeployer deploy gas:", g - gasleft());
        identity = IdentityRegistryUpgradeable(deployer.identityRegistry());
        reputation = ReputationRegistryUpgradeable(deployer.reputationRegistry());
    }

    function test_deployer_wiresEverything() public view {
        assertEq(identity.owner(), owner);
        assertEq(reputation.owner(), owner);
        assertEq(deployer.registryOwner(), owner);
        assertEq(identity.name(), "AgentIdentity");
        assertEq(identity.symbol(), "AGENT");
        assertEq(identity.getVersion(), "2.0.0");
        assertEq(reputation.getVersion(), "2.0.0");
        assertEq(reputation.getIdentityRegistry(), address(identity));
        assertEq(
            address(uint160(uint256(vm.load(address(identity), IMPLEMENTATION_SLOT)))),
            deployer.identityImplementation()
        );
        assertEq(
            address(uint160(uint256(vm.load(address(reputation), IMPLEMENTATION_SLOT)))),
            deployer.reputationImplementation()
        );
    }

    function test_deployer_rejectsZeroOwner() public {
        vm.expectRevert(ERC8004RegistryDeployer.ZeroOwner.selector);
        new ERC8004RegistryDeployer(address(0));
    }

    function test_initializersCannotBeReplayed() public {
        vm.expectRevert();
        identity.initialize();
        vm.prank(owner);
        vm.expectRevert(); // already at version 2
        identity.initialize();
        vm.expectRevert();
        reputation.initialize(address(1));
    }

    function test_onlyOwnerCanUpgrade() public {
        address newImpl = address(new IdentityRegistryUpgradeable());
        vm.expectRevert(
            abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, address(this))
        );
        UUPSUpgradeable(address(identity)).upgradeToAndCall(newImpl, "");
        vm.prank(owner);
        UUPSUpgradeable(address(identity)).upgradeToAndCall(newImpl, "");
    }

    function test_bootstrapImplementationIsLocked() public {
        RegistryBootstrap b = new RegistryBootstrap();
        vm.expectRevert();
        b.initialize(address(this), address(0));
    }

    function test_keeperRegistersAgent_walletIsKeeper() public {
        vm.prank(keeper);
        uint256 agentId = identity.register(URI);
        assertEq(agentId, 0, "first agent id");
        assertEq(identity.ownerOf(agentId), keeper);
        assertEq(identity.tokenURI(agentId), URI);
        assertEq(identity.getAgentWallet(agentId), keeper, "agentWallet defaults to the registering wallet");
    }

    function test_payerFeedback_andKeeperSelfFeedbackRejected() public {
        vm.prank(keeper);
        uint256 agentId = identity.register(URI);

        vm.prank(keeper);
        vm.expectRevert(bytes("Self-feedback not allowed"));
        reputation.giveFeedback(agentId, 100, 0, "on-time", "diviso", "", "", bytes32(0));

        vm.prank(payer);
        reputation.giveFeedback(agentId, 5, 0, "on-time", "diviso", "", "", bytes32(0));
        address other = makeAddr("otherPayer");
        vm.prank(other);
        reputation.giveFeedback(agentId, 4, 0, "on-time", "diviso", "", "", bytes32(0));

        address[] memory clients = reputation.getClients(agentId);
        assertEq(clients.length, 2);
        (uint64 count, int128 value, uint8 decimals) = reputation.getSummary(agentId, clients, "", "");
        assertEq(count, 2);
        console2.log("summary value / decimals:", uint256(uint128(value)), decimals);
        (int128 v,, string memory tag1,, bool revoked) = reputation.readFeedback(agentId, payer, 1);
        assertEq(v, 5);
        assertEq(tag1, "on-time");
        assertFalse(revoked);
    }
}
