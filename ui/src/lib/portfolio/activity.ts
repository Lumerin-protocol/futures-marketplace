import { PERPETUAL_INSTRUMENT } from "../instruments";
import { realizedPnlAfterFees } from "../portfolioPnl";
import type { ActivityItem, ActivityKind, PortfolioVenue } from "./model";

/** One `Trade` row from either venue, normalized. Quantities in the venue's units. */
export interface TradeInput {
  id: string;
  venue: PortfolioVenue;
  /** Futures only. */
  expirationAt?: number;
  /** Unix seconds. */
  timestamp: number;
  /** Signed: positive = bought. */
  tradeQuantity: bigint;
  netQuantityAfter: bigint;
  quantityScale: bigint;
  tradePrice: bigint;
  tradingFee: bigint;
  liquidationFee: bigint | null;
  /** Price PnL, as the indexer reports it. */
  realizedPnl: bigint;
  isLiquidation: boolean;
  /** Futures only: matched fills folded into the trade. */
  fillCount?: number;
  transactionHash: string;
}

const abs = (value: bigint) => (value < 0n ? -value : value);

/**
 * What a trade did to the position.
 *
 * The indexer splits a reversal into a closing trade and an opening one, so a
 * single row never flips. A futures exit with no matched fill that is not a
 * liquidation is the cash settlement at expiry.
 */
export function classifyTrade(trade: TradeInput): ActivityKind {
  if (trade.isLiquidation) return "liquidated";
  if (trade.venue === "futures" && trade.fillCount === 0) return "settled";
  const before = trade.netQuantityAfter - trade.tradeQuantity;
  if (before === 0n) return "opened";
  if (trade.netQuantityAfter === 0n) return "closed";
  return abs(trade.netQuantityAfter) > abs(before) ? "increased" : "reduced";
}

export function toActivityItem(trade: TradeInput): ActivityItem {
  return {
    id: `${trade.venue}:${trade.id}`,
    venue: trade.venue,
    instrument:
      trade.venue === "perpetual" || trade.expirationAt === undefined
        ? PERPETUAL_INSTRUMENT
        : { mode: "futures", expirationAt: trade.expirationAt },
    kind: classifyTrade(trade),
    time: trade.timestamp,
    quantity: trade.tradeQuantity,
    quantityScale: trade.quantityScale,
    price: trade.tradePrice,
    fee: trade.tradingFee + (trade.liquidationFee ?? 0n),
    realizedPnl: realizedPnlAfterFees(trade.realizedPnl, trade.tradingFee, trade.liquidationFee),
    txHash: trade.transactionHash,
  };
}

/** Both venues' trades as one list, newest first. */
export function mergeActivity(lists: readonly (readonly TradeInput[])[], limit: number): ActivityItem[] {
  return lists
    .flat()
    .map(toActivityItem)
    .sort((a, b) => b.time - a.time || (a.id < b.id ? 1 : -1))
    .slice(0, limit);
}

export const ACTIVITY_LABELS: Record<ActivityKind, string> = {
  opened: "Opened",
  increased: "Increased",
  reduced: "Reduced",
  closed: "Closed",
  liquidated: "Liquidated",
  settled: "Settled",
};
