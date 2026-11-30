import {
  futuresUnrealizedPnl,
  imRequired,
  mmRequired,
  perpUnrealizedPnl,
  type AccountSnapshot,
  type MMParams,
} from "@hashpower/portfolio-margin";
import {
  marginRatioPercent,
  marginTier,
  type MarginRatioThresholds,
  type MarginShocks,
  type MarginTier,
} from "../marginRisk";
import type { LiquidationLevel } from "../portfolioMargin";
import type { ExposureSummary, PortfolioLeg, PortfolioRiskSummary } from "./model";

/**
 * Exposure across the open legs, in notional and in hashrate.
 *
 * A settled expiry is left out: its price is pinned, so it has PnL awaiting the
 * sweep but no market risk, the same rule `netExposure` applies.
 */
export function summarizeExposure(legs: readonly PortfolioLeg[]): ExposureSummary {
  let long = 0n;
  let short = 0n;
  let longHashrate = 0;
  let shortHashrate = 0;
  for (const leg of legs) {
    if (leg.isSettled) continue;
    const hashrate = Number(leg.netQuantity) / Number(leg.quantityScale);
    if (leg.exposure > 0n) {
      long += leg.exposure;
      longHashrate += hashrate;
    } else if (leg.exposure < 0n) {
      short -= leg.exposure;
      shortHashrate -= hashrate;
    }
  }
  return {
    long,
    short,
    net: long - short,
    gross: long + short,
    longHashrate,
    shortHashrate,
    netHashrate: longHashrate - shortHashrate,
  };
}

/** `index × (1 + fraction)`, to a basis point. */
export function shiftPrice(index: bigint, fraction: number): bigint {
  const bps = BigInt(Math.round(fraction * 10_000));
  return (index * (10_000n + bps)) / 10_000n;
}

/** Unrealized PnL across both venues at index `P`, as the engine values it. */
function unrealizedAt(snapshot: AccountSnapshot, params: MMParams, P: bigint): bigint {
  return futuresUnrealizedPnl(snapshot, P) + perpUnrealizedPnl(snapshot, params, P);
}

/** Change in unrealized PnL if the index moves by `fraction`, every mark moving with it. */
export function pnlAtMove(
  snapshot: AccountSnapshot,
  params: MMParams,
  index: bigint,
  fraction: number,
): bigint {
  return unrealizedAt(snapshot, params, shiftPrice(index, fraction)) - unrealizedAt(snapshot, params, index);
}

export interface RiskInputs {
  legs: readonly PortfolioLeg[];
  equity: bigint | null;
  index: bigint;
  /** `useLiquidationThresholds`: the account-wide level, if one exists. */
  liquidation: LiquidationLevel | undefined;
  alreadyUnderwater: boolean;
  /** The margin snapshot and parameters, once loaded; sensitivity needs both. */
  snapshot?: AccountSnapshot;
  params?: MMParams;
}

export function summarizeRisk({
  legs,
  equity,
  index,
  liquidation,
  alreadyUnderwater,
  snapshot,
  params,
}: RiskInputs): PortfolioRiskSummary {
  const exposure = summarizeExposure(legs);
  const liquidationPrice = liquidation?.price ?? null;
  let leverage: number | null = null;
  if (equity !== null && equity > 0n) leverage = Number(exposure.gross) / Number(equity);

  return {
    index,
    liquidationPrice,
    liquidationDirection: liquidation?.direction ?? null,
    alreadyUnderwater,
    distanceToLiquidation:
      liquidationPrice !== null && index > 0n ? Number(liquidationPrice - index) / Number(index) : null,
    exposure,
    pnlPerPercent: snapshot && params ? pnlAtMove(snapshot, params, index, 0.01) : null,
    leverage,
  };
}

/** One row of the stress test: the account if the index moved by `move`. */
export interface StressRow {
  move: number;
  index: bigint;
  equity: bigint;
  maintenanceMargin: bigint;
  ratioPercent: number | null;
  tier: MarginTier;
}

export const STRESS_MOVES: readonly number[] = [-0.3, -0.2, -0.1, -0.05, 0, 0.05, 0.1, 0.2, 0.3];

/**
 * Reprices the whole account at each index move with the engine's own model, so
 * the margin ratio and tier here are the ones the account panel would show at
 * that price.
 */
export function stressTest(
  snapshot: AccountSnapshot,
  params: MMParams,
  index: bigint,
  shocks: MarginShocks,
  thresholds: MarginRatioThresholds,
  moves: readonly number[] = STRESS_MOVES,
): StressRow[] {
  return moves.map((move) => {
    const P = shiftPrice(index, move);
    const im = imRequired(snapshot, params, P);
    const mm = mmRequired(snapshot, params, P);
    const ratioPercent = marginRatioPercent(snapshot.balance, im, mm, shocks);
    return {
      move,
      index: P,
      equity: snapshot.balance + unrealizedAt(snapshot, params, P),
      maintenanceMargin: mm,
      ratioPercent,
      tier: marginTier(ratioPercent, thresholds),
    };
  });
}
