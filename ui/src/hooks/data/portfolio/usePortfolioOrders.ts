import type { AccountSnapshot, MMParams } from "@hashpower/portfolio-margin";
import { useMemo } from "react";
import type { Loadable, PortfolioOrders } from "../../../lib/portfolio/model";
import { marginHeldByOrders, type OrderInput, toOpenOrders } from "../../../lib/portfolio/orders";
import { QUANTITY_SCALE } from "../../../lib/units";
import { getUserFuturesOrders, type ParticipantOrder } from "../getUserFuturesOrders";
import { ACTIVE_PERPS_ORDER_STATUSES, type PerpsOrder, useUserPerpsOrders } from "../perps/useUserPerpsOrders";

const fromFuturesOrder = (order: ParticipantOrder): OrderInput => ({
  id: order.id,
  venue: "futures",
  expirationAt: order.expirationAt,
  isBuy: order.isBuy,
  price: order.pricePerDay,
  remaining: BigInt(order.quantity),
  original: BigInt(order.originalQuantity),
  filled: BigInt(order.filledQuantity),
  quantityScale: 1n,
  createdAt: Number(order.timestamp),
});

const fromPerpsOrder = (order: PerpsOrder): OrderInput => ({
  id: order.id,
  venue: "perpetual",
  isBuy: order.isBuy,
  price: order.price,
  remaining: order.quantity,
  original: order.originalQuantity,
  filled: order.filledQuantity,
  quantityScale: QUANTITY_SCALE,
  createdAt: Number(order.createdAt),
});

interface MarginInputs {
  snapshot: AccountSnapshot | undefined;
  params: MMParams | undefined;
  index: bigint | undefined;
}

/**
 * Resting orders on both venues and the initial margin they hold. Both reads are
 * the entries the venue snapshots keep fresh for the trading page's order tables,
 * so this adds no request of its own.
 */
export function usePortfolioOrders(
  address: `0x${string}` | undefined,
  { snapshot, params, index }: MarginInputs,
): Loadable<PortfolioOrders> {
  const futures = getUserFuturesOrders(address);
  const perps = useUserPerpsOrders(address, { statuses: ACTIVE_PERPS_ORDER_STATUSES });

  return useMemo(() => {
    const futuresOrders = futures.data?.data?.orders;
    const perpsOrders = perps.data?.data?.orders;
    const isLoading = futures.isLoading || perps.isLoading;
    if (isLoading || (futuresOrders === undefined && perpsOrders === undefined)) {
      return { data: null, isLoading, isRefreshing: false, isError: futures.isError && perps.isError };
    }
    const orders = toOpenOrders([
      ...(perpsOrders ?? []).map(fromPerpsOrder),
      ...(futuresOrders ?? []).filter((order) => order.isActive).map(fromFuturesOrder),
    ]);
    return {
      data: {
        orders,
        marginHeld: snapshot && params && index ? marginHeldByOrders(snapshot, params, index) : null,
      },
      isLoading: false,
      // Snapshot-fed: a refetch is the 5 s tick, not news worth signalling.
      isRefreshing: false,
      isError: false,
    };
  }, [futures.data, perps.data, futures.isLoading, perps.isLoading, futures.isError, perps.isError, snapshot, params, index]);
}
