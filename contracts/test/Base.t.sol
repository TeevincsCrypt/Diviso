// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {MockTUSD8} from "./mocks/MockTUSD8.sol";

/// @notice Shared helpers for the Diviso tests.
abstract contract DivisoBase is Test {
    MockTUSD8 internal token;
    address internal payer;
    uint256 internal payerKey;

    function _setUpToken() internal {
        token = new MockTUSD8();
        (payer, payerKey) = makeAddrAndKey("payer");
    }

    function _recipients(uint256 n) internal pure returns (address[] memory r) {
        r = new address[](n);
        for (uint256 i; i < n; ++i) {
            r[i] = address(uint160(0x1000 + i));
        }
    }

    /// @dev Even split; the last recipient gets the leftover basis points.
    function _evenBps(uint256 n) internal pure returns (uint16[] memory b) {
        b = new uint16[](n);
        uint256 each = 10_000 / n;
        for (uint256 i; i < n; ++i) {
            b[i] = uint16(each);
        }
        b[n - 1] = uint16(10_000 - each * (n - 1));
    }

    function _bps3(uint16 a, uint16 b, uint16 c) internal pure returns (uint16[] memory out) {
        out = new uint16[](3);
        (out[0], out[1], out[2]) = (a, b, c);
    }

    /// @dev A random valid bps vector of length n (each >= 1, sum 10,000) derived from `seed`.
    function _randomBps(uint256 n, uint256 seed) internal pure returns (uint16[] memory b) {
        b = new uint16[](n);
        uint256 remaining = 10_000 - n; // every recipient gets 1 bps guaranteed
        for (uint256 i; i + 1 < n; ++i) {
            uint256 extra = remaining == 0 ? 0 : uint256(keccak256(abi.encode(seed, i))) % (remaining + 1);
            // spread more evenly: take at most 2x the fair share of what's left
            uint256 fair = (remaining * 2) / (n - i);
            if (extra > fair) extra = fair;
            b[i] = uint16(1 + extra);
            remaining -= extra;
        }
        b[n - 1] = uint16(1 + remaining);
    }

    function _signPermit(uint256 key, address owner, address spender, uint256 value, uint256 deadline)
        internal
        view
        returns (uint8 v, bytes32 r, bytes32 s)
    {
        bytes32 structHash = keccak256(
            abi.encode(token.PERMIT_TYPEHASH(), owner, spender, value, token.nonces(owner), deadline)
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", token.DOMAIN_SEPARATOR(), structHash));
        return vm.sign(key, digest);
    }

    function _sum(uint256[] memory a) internal pure returns (uint256 s) {
        for (uint256 i; i < a.length; ++i) {
            s += a[i];
        }
    }
}
