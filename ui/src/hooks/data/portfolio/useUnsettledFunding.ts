import { useReadContract } from "wagmi";
import { HashPowerPerpsDEXAbi } from "derivatives-marketplace-abi/HashPowerPerpsDEX.ts";
import { withErrors } from "../../../lib/withErrors";

const PERPS_ADDRESS = process.env.REACT_APP_PERPS_TOKEN_ADDRESS as `0x${string}` | undefined;

/**
 * Perps funding accrued since the position last changed, signed the way the page
 * shows money: positive when the account receives it. The contract returns what
 * the account owes, so the sign is flipped here. `null` until read.
 */
export function useUnsettledFunding(address: `0x${string}` | undefined): bigint | null {
  const { data } = useReadContract({
    address: PERPS_ADDRESS,
    abi: withErrors(HashPowerPerpsDEXAbi),
    functionName: "getPendingFunding",
    args: address ? [address] : undefined,
    query: { enabled: !!address && !!PERPS_ADDRESS, refetchInterval: 10_000 },
  });
  return typeof data === "bigint" ? -data : null;
}
