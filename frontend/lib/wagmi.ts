import type { Chain } from "viem";
import { createConfig, http } from "wagmi";
import { hardhat, polygonAmoy, sepolia } from "wagmi/chains";
import { injected, mock } from "wagmi/connectors";

const supportedChains = { hardhat, sepolia, amoy: polygonAmoy } as const;
type SupportedChainName = keyof typeof supportedChains;

const chainName = (process.env.NEXT_PUBLIC_CHAIN ?? "hardhat") as SupportedChainName;
if (!(chainName in supportedChains)) {
  throw new Error(`NEXT_PUBLIC_CHAIN must be one of: ${Object.keys(supportedChains).join(", ")}`);
}

// The one chain the deployed contracts live on. Reads, writes and wallet connections all target it.
export const targetChain: Chain = supportedChains[chainName];
// The chain's own currency symbol: ETH locally, POL on Polygon Amoy.
export const nativeSymbol = targetChain.nativeCurrency.symbol;

const localWalletAddress = process.env.NEXT_PUBLIC_LOCAL_WALLET_ADDRESS as `0x${string}`;
const useLocalWallet = chainName === "hardhat" && process.env.NEXT_PUBLIC_USE_LOCAL_WALLET === "true";

export const wagmiConfig = createConfig({
  chains: [targetChain] as [Chain],
  connectors: [
    ...(useLocalWallet ? [mock({ accounts: [localWalletAddress] })] : []),
    injected(),
  ],
  transports: {
    [targetChain.id]: http(process.env.NEXT_PUBLIC_RPC_URL || undefined),
  },
});
