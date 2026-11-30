import { useMemo } from "react";
import { mergeActivity, type TradeInput } from "../../../lib/portfolio/activity";
import type { ActivityItem, Loadable } from "../../../lib/portfolio/model";
import { QUANTITY_SCALE } from "../../../lib/units";
import { type UserTrade, useUserTrades } from "../perps/useUserTrades";
import { type UserFuturesTrade, useUserFuturesTrades } from "../useUserFuturesTrades";

/** Rows the Overview shows. Both venues' first history pages are fetched anyway. */
const RECENT_ACTIVITY_LIMIT = 8;

const fromFuturesTrade = (trade: UserFuturesTrade): TradeInput => ({
  id: trade.id,
  venue: "futures",
  expirationAt: Number(trade.expirationAt),
  timestamp: Number(trade.timestamp),
  tradeQuantity: BigInt(trade.tradeQuantity),
  netQuantityAfter: BigInt(trade.netQuantityAfter),
  quantityScale: 1n,
  tradePrice: trade.tradePrice,
  tradingFee: trade.tradingFee,
  liquidationFee: trade.liquidationFee,
  realizedPnl: trade.realizedPnl,
  isLiquidation: trade.isLiquidation,
  fillCount: trade.fillCount,
  transactionHash: trade.transactionHash,
});

const fromPerpsTrade = (trade: UserTrade): TradeInput => ({
  id: trade.id,
  venue: "perpetual",
  timestamp: Number(trade.timestamp),
  tradeQuantity: trade.tradeQuantity,
  netQuantityAfter: trade.netQuantityAfter,
  quantityScale: QUANTITY_SCALE,
  tradePrice: trade.tradePrice,
  tradingFee: trade.tradingFee,
  liquidationFee: trade.liquidationFee,
  realizedPnl: trade.realizedPnl,
  isLiquidation: trade.isLiquidation,
  transactionHash: trade.transactionHash,
});

/**
 * The account's latest trades on both venues, newest first.
 *
 * Built on the trade-history hooks the trading page's tables use, so it shares
 * their cache and their first page, and like them it is never polled: new trades
 * arrive when a transaction resets the histories (`refreshVenueViews`).
 */
export function usePortfolioActivity(address: `0x${string}` | undefined): Loadable<ActivityItem[]> {
  const futures = useUserFuturesTrades(address);
  const perps = useUserTrades(address);

  return useMemo(() => {
    const isLoading = futures.loading || perps.loading;
    const failed = futures.error != null && perps.error != null;
    return {
      data:
        isLoading || failed
          ? null
          : mergeActivity([futures.data.map(fromFuturesTrade), perps.data.map(fromPerpsTrade)], RECENT_ACTIVITY_LIMIT),
      isLoading,
      isRefreshing: false,
      isError: failed,
    };
  }, [futures.data, perps.data, futures.loading, perps.loading, futures.error, perps.error]);
}
