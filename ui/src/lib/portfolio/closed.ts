import { PERPETUAL_INSTRUMENT } from "../instruments";
import type { ClosedPosition, PortfolioVenue } from "./model";

/** A closed `PositionSession`, as either indexer reports it. */
export interface SessionInput {
  id: string;
  venue: PortfolioVenue;
  /** Futures only. */
  expirationAt?: bigint;
  entryPrice: bigint;
  closePrice: bigint;
  maxQuantity: bigint;
  liquidatedQuantity: bigint;
  realizedPnl: bigint;
  /** Positive = paid, negative = rebate. */
  tradingFees: bigint;
  /** Liquidation fees on the session's trades; the session's own fee total leaves them out. */
  liquidationFees: bigint;
  /** Perps only. Positive = received. */
  fundingFees?: bigint;
  /** Unix seconds. */
  openedAt: number;
  lastTradeAt: number;
  /** Signed quantity of the session's first trade; `null` if it has none. */
  openingQuantity: bigint | null;
  quantityScale: bigint;
}

export function toClosedPosition(session: SessionInput): ClosedPosition {
  const funding = session.fundingFees ?? 0n;
  const fees = session.tradingFees + session.liquidationFees;
  const opening = session.openingQuantity;
  return {
    id: `${session.venue}:${session.id}`,
    venue: session.venue,
    instrument:
      session.venue === "perpetual" || session.expirationAt === undefined
        ? PERPETUAL_INSTRUMENT
        : { mode: "futures", expirationAt: Number(session.expirationAt) },
    isLong: opening === null || opening === 0n ? null : opening > 0n,
    size: session.maxQuantity,
    quantityScale: session.quantityScale,
    entryPrice: session.entryPrice,
    exitPrice: session.closePrice,
    openedAt: session.openedAt,
    closedAt: session.lastTradeAt,
    realizedPnl: session.realizedPnl,
    fees,
    funding,
    net: session.realizedPnl - fees + funding,
    liquidated: session.liquidatedQuantity > 0n,
    // The settlement is the session's last trade, booked at the expiry or just after.
    settled:
      session.venue === "futures" &&
      session.expirationAt !== undefined &&
      BigInt(session.lastTradeAt) >= session.expirationAt,
  };
}

export interface PerformanceSummary {
  /** Newest close first. */
  positions: ClosedPosition[];
  /** A win is a position whose net PnL (after fees and funding) is above zero. */
  wins: number;
  losses: number;
  /** Wins over every closed position; a break-even counts against it. */
  winRate: number | null;
  avgWin: bigint | null;
  /** Negative. */
  avgLoss: bigint | null;
  /** Gross wins over gross losses; infinite with wins and no losses. */
  profitFactor: number | null;
  best: ClosedPosition | null;
  worst: ClosedPosition | null;
  net: bigint;
  avgHoldSeconds: number | null;
}

export function summarizePerformance(positions: readonly ClosedPosition[]): PerformanceSummary {
  const sorted = [...positions].sort((a, b) => b.closedAt - a.closedAt || (a.id < b.id ? 1 : -1));
  let wins = 0;
  let losses = 0;
  let grossWin = 0n;
  let grossLoss = 0n;
  let net = 0n;
  let held = 0;
  let best: ClosedPosition | null = null;
  let worst: ClosedPosition | null = null;
  for (const position of sorted) {
    net += position.net;
    held += position.closedAt - position.openedAt;
    if (position.net > 0n) {
      wins += 1;
      grossWin += position.net;
    } else if (position.net < 0n) {
      losses += 1;
      grossLoss -= position.net;
    }
    if (best === null || position.net > best.net) best = position;
    if (worst === null || position.net < worst.net) worst = position;
  }
  const count = sorted.length;
  let profitFactor: number | null = null;
  if (grossLoss > 0n) profitFactor = Number(grossWin) / Number(grossLoss);
  else if (grossWin > 0n) profitFactor = Number.POSITIVE_INFINITY;
  return {
    positions: sorted,
    wins,
    losses,
    winRate: count > 0 ? wins / count : null,
    avgWin: wins > 0 ? grossWin / BigInt(wins) : null,
    avgLoss: losses > 0 ? -grossLoss / BigInt(losses) : null,
    profitFactor,
    best,
    worst,
    net,
    avgHoldSeconds: count > 0 ? held / count : null,
  };
}
