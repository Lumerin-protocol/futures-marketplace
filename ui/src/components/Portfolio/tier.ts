import type { MarginTier } from "../../lib/marginRisk";
import { tokens } from "../../styles/tokens";

export const TIER_LABELS: Record<MarginTier, string> = {
  healthy: "Healthy",
  caution: "Caution",
  danger: "Danger",
  liquidatable: "Liquidatable",
};

/** The account panel's tier colours, so the two pages agree on what a state looks like. */
export const tierColor = (tier: MarginTier): string => {
  if (tier === "liquidatable" || tier === "danger") return tokens.trading.short;
  if (tier === "caution") return tokens.trading.highlight;
  return tokens.trading.long;
};
