import type { MarkRange } from "@hashpower/portfolio-margin";
import { PERPETUAL_INSTRUMENT } from "../instruments";
import { legMarkPrice, type MarkableLeg } from "../portfolioPnl";
import type { PortfolioLeg } from "./model";

/** An open leg as the venue readers return it (`OpenPositionLeg`), before it is priced. */
export interface LegInput extends MarkableLeg {
  entryPrice: bigint;
  quantityScale: bigint;
}

export interface LegPricing {
  /** The index (futures `getMarketPrice`). */
  index: bigint;
  /** Perps `getMarketPrice`: the glide. Absent, the index. */
  perpsMark?: bigint;
  /** Each held or listed expiry's mark range. Absent, the index. */
  markRanges?: ReadonlyMap<bigint, MarkRange>;
  /**
   * Perps drift not yet folded into the entry value (+ = the account gains). Part of
   * that position's PnL, so it is added to the perps leg and the legs still sum to
   * the account's unrealized figure.
   */
  perpsPendingDrift?: bigint;
}

/**
 * Prices every open leg, perps first and then futures by expiry.
 *
 * Uses the same mark rule and the same per-leg rounding as the header's
 * `sumUnrealizedPnl`, so the rows add up to the account's unrealized PnL.
 */
export function toPortfolioLegs(
  input: { futures: readonly LegInput[]; perps: readonly LegInput[] },
  pricing: LegPricing,
): PortfolioLeg[] {
  const legs: PortfolioLeg[] = [];

  for (const leg of input.perps) {
    if (leg.netQuantity === 0n) continue;
    const markPrice = legMarkPrice(leg, true, pricing.index, pricing.perpsMark, pricing.markRanges);
    legs.push({
      id: "perpetual",
      venue: "perpetual",
      instrument: PERPETUAL_INSTRUMENT,
      netQuantity: leg.netQuantity,
      quantityScale: leg.quantityScale,
      entryPrice: leg.entryPrice,
      markPrice,
      isSettled: false,
      exposure: (leg.netQuantity * markPrice) / leg.quantityScale,
      unrealizedPnl:
        ((markPrice - leg.entryPrice) * leg.netQuantity) / leg.quantityScale +
        (pricing.perpsPendingDrift ?? 0n),
    });
  }

  const futures = input.futures
    .filter((leg) => leg.netQuantity !== 0n && leg.expirationAt !== undefined)
    .sort((a, b) => Number((a.expirationAt ?? 0n) - (b.expirationAt ?? 0n)));
  for (const leg of futures) {
    const expirationAt = leg.expirationAt ?? 0n;
    const markPrice = legMarkPrice(leg, false, pricing.index, pricing.perpsMark, pricing.markRanges);
    legs.push({
      id: expirationAt.toString(),
      venue: "futures",
      instrument: { mode: "futures", expirationAt: Number(expirationAt) },
      netQuantity: leg.netQuantity,
      quantityScale: leg.quantityScale,
      entryPrice: leg.entryPrice,
      markPrice,
      isSettled: leg.settlementPrice !== null,
      exposure: (leg.netQuantity * markPrice) / leg.quantityScale,
      unrealizedPnl: ((markPrice - leg.entryPrice) * leg.netQuantity) / leg.quantityScale,
    });
  }

  return legs;
}
