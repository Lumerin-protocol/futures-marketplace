import type { ReactNode } from "react";
import { useAccount } from "wagmi";

/**
 * Renders its children only while a wallet is connected, or being restored from
 * the last session. Its own module so wagmi stays out of the app shell's bundle:
 * mount it lazily, inside `Web3ProviderLazy`.
 */
export const WhenConnected = ({ children }: { children: ReactNode }) => {
  const { isConnected, isReconnecting } = useAccount();
  return isConnected || isReconnecting ? children : null;
};
