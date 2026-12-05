import { domainSeparator, parseAbi, parseSignature, type Address, type Hex, type PublicClient, type WalletClient } from "viem";

/** The subset of tUSD8 (FiatTokenV2-style ERC-20 + EIP-2612) the app uses. */
export const erc20Abi = parseAbi([
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function version() view returns (string)",
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 value) returns (bool)",
  "function nonces(address owner) view returns (uint256)",
  "function DOMAIN_SEPARATOR() view returns (bytes32)",
]);

export interface PermitDomain {
  name: string;
  version: string;
  chainId: number;
  verifyingContract: Address;
}

/**
 * Finds the EIP-712 domain that reproduces the token's own DOMAIN_SEPARATOR. On Aevum testnet that is
 * ("tUSD8", "2", 44005, token), checked on chain. On a local fork the token may have cached 44005, so we try both
 * chain ids. Returns undefined when nothing matches: the app then falls back to approve + pay.
 */
export async function findPermitDomain(client: PublicClient, token: Address, chainId: number): Promise<PermitDomain | undefined> {
  try {
    const [name, sep] = await Promise.all([
      client.readContract({ address: token, abi: erc20Abi, functionName: "name" }),
      client.readContract({ address: token, abi: erc20Abi, functionName: "DOMAIN_SEPARATOR" }),
    ]);
    let version = "2";
    try {
      version = await client.readContract({ address: token, abi: erc20Abi, functionName: "version" });
    } catch {
      /* FiatToken v2 exposes version(); "2" is its value */
    }
    for (const id of [...new Set([chainId, 44005])]) {
      const d: PermitDomain = { name, version, chainId: id, verifyingContract: token };
      if (domainSeparator({ domain: d }).toLowerCase() === sep.toLowerCase()) return d;
    }
  } catch {
    /* token without permit */
  }
  return undefined;
}

export interface PermitSig {
  deadline: bigint;
  v: number;
  r: Hex;
  s: Hex;
}

/** Signs an EIP-2612 permit for EXACTLY `value`, valid for 20 minutes. */
export async function signPermit(
  client: PublicClient,
  wallet: WalletClient,
  owner: Address,
  spender: Address,
  value: bigint,
  domain: PermitDomain,
): Promise<PermitSig> {
  const nonce = await client.readContract({ address: domain.verifyingContract, abi: erc20Abi, functionName: "nonces", args: [owner] });
  const block = await client.getBlock();
  const deadline = block.timestamp + 20n * 60n;
  const signature = await wallet.signTypedData({
    account: owner,
    domain,
    types: {
      Permit: [
        { name: "owner", type: "address" },
        { name: "spender", type: "address" },
        { name: "value", type: "uint256" },
        { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint256" },
      ],
    },
    primaryType: "Permit",
    message: { owner, spender, value, nonce, deadline },
  });
  const { r, s, v, yParity } = parseSignature(signature);
  return { deadline, r, s, v: Number(v ?? BigInt(yParity + 27)) };
}
