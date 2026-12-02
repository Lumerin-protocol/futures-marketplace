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
import type { ExposureSummary, PortfolioLeg, PortfolioRiskSummary, ScenarioRow } from "./model";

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

/** Every whole-percent index move from −50% to +50%: what the what-if slider can reach. */
export const SCENARIO_MOVES: readonly number[] = Array.from({ length: 101 }, (_, i) => (i - 50) / 100);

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
  moves: readonly number[] = SCENARIO_MOVES,
): ScenarioRow[] {
  const unrealizedNow = unrealizedAt(snapshot, params, index);
  return moves.map((move) => {
    const P = shiftPrice(index, move);
    const im = imRequired(snapshot, params, P);
    const mm = mmRequired(snapshot, params, P);
    const unrealized = unrealizedAt(snapshot, params, P);
    const ratioPercent = marginRatioPercent(snapshot.balance, im, mm, shocks);
    return {
      move,
      index: P,
      pnlChange: unrealized - unrealizedNow,
      equity: snapshot.balance + unrealized,
      maintenanceMargin: mm,
      ratioPercent,
      tier: marginTier(ratioPercent, thresholds),
    };
  });
}

export interface TierRun {
  tier: MarginTier;
  /** First and last row index of the run, inclusive. */
  start: number;
  end: number;
}

/** Neighbouring scenario rows in the same tier, merged: the bands of the what-if bar. */
export function tierRuns(rows: readonly ScenarioRow[]): TierRun[] {
  const runs: TierRun[] = [];
  rows.forEach((row, index) => {
    const last = runs[runs.length - 1];
    if (last && last.tier === row.tier) last.end = index;
    else runs.push({ tier: row.tier, start: index, end: index });
  });
  return runs;
}
