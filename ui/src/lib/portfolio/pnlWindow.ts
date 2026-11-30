import type { PnlBreakdown, PnlPoint, PortfolioPeriod, PortfolioPnlWindow, PortfolioVenue } from "./model";

/** An amount booked at a moment, unix seconds. */
export interface TimedAmount {
  timestamp: number;
  amount: bigint;
}

/** One venue's reads for a period. */
export interface VenuePnlInputs {
  venue: PortfolioVenue;
  /** `User.realizedPnl` now; `null` when the account has never traded the venue. */
  lifetimeRealized: bigint | null;
  /**
   * `Trade.cumulativeRealizedPnl` of the newest trade before each sample time, aligned
   * with the times passed to `buildPnlWindow`; `null` where the account had not traded
   * yet. The first entry is the period's baseline.
   */
  samples: readonly (bigint | null)[];
  /** Fees paid at or after the period start: trading plus liquidation, + = paid. */
  fees: readonly TimedAmount[];
  /** Funding settled at or after the period start, + = received. Perps only. */
  funding: readonly TimedAmount[];
}

export const ZERO_BREAKDOWN: PnlBreakdown = { realized: 0n, fees: 0n, funding: 0n, net: 0n };

const addBreakdowns = (a: PnlBreakdown, b: PnlBreakdown): PnlBreakdown => ({
  realized: a.realized + b.realized,
  fees: a.fees + b.fees,
  funding: a.funding + b.funding,
  net: a.net + b.net,
});

/** Running totals of `rows` before each boundary; the last boundary takes every row. */
function cumulativeBefore(rows: readonly TimedAmount[], boundaries: readonly number[]): bigint[] {
  const sorted = [...rows].sort((a, b) => a.timestamp - b.timestamp);
  const totals: bigint[] = [];
  let index = 0;
  let running = 0n;
  for (const boundary of boundaries) {
    while (index < sorted.length && sorted[index].timestamp < boundary) {
      running += sorted[index].amount;
      index += 1;
    }
    totals.push(running);
  }
  return totals;
}

/**
 * Realized PnL over a period, net of fees and with perps funding added, as totals
 * and as a cumulative series that starts at zero on the period start.
 *
 * Each sample costs one baseline row (the same trick as the header's 30D figure:
 * lifetime total minus the running total carried by the newest trade before the
 * boundary), so the series is cheap however much the account has traded. Fees and
 * funding are booked when they were paid, so an opening trade shows its fee as a
 * loss. `times` are the sample times, ascending and before `nowSeconds`.
 */
export function buildPnlWindow(
  period: PortfolioPeriod,
  times: readonly number[],
  nowSeconds: number,
  venues: readonly VenuePnlInputs[],
): PortfolioPnlWindow {
  const boundaries = [...times, Number.POSITIVE_INFINITY];
  const values = boundaries.map(() => 0n);
  const perVenue: Partial<Record<PortfolioVenue, PnlBreakdown>> = {};
  let total = ZERO_BREAKDOWN;

  for (const venue of venues) {
    const lifetime = venue.lifetimeRealized;
    if (lifetime === null) {
      perVenue[venue.venue] = ZERO_BREAKDOWN;
      continue;
    }
    const baseline = venue.samples[0] ?? 0n;
    const fees = cumulativeBefore(venue.fees, boundaries);
    const funding = cumulativeBefore(venue.funding, boundaries);

    boundaries.forEach((_, i) => {
      const cumulative = i < times.length ? (venue.samples[i] ?? 0n) : lifetime;
      values[i] += cumulative - baseline - fees[i] + funding[i];
    });

    const last = boundaries.length - 1;
    const realized = lifetime - baseline;
    const breakdown: PnlBreakdown = {
      realized,
      fees: fees[last],
      funding: funding[last],
      net: realized - fees[last] + funding[last],
    };
    perVenue[venue.venue] = breakdown;
    total = addBreakdowns(total, breakdown);
  }

  const series: PnlPoint[] = times.map((time, i) => ({ time, value: values[i] }));
  series.push({ time: nowSeconds, value: values[values.length - 1] });

  return { period, start: times[0], total, perVenue, series };
}
