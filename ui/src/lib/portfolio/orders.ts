import { imRequired, type AccountSnapshot, type MMParams, type RestingOrders } from "@hashpower/portfolio-margin";
import { PERPETUAL_INSTRUMENT } from "../instruments";
import type { OpenOrder, PortfolioVenue } from "./model";

/** One resting order, as either venue's order read reports it. */
export interface OrderInput {
  id: string;
  venue: PortfolioVenue;
  /** Futures only. */
  expirationAt?: bigint;
  isBuy: boolean;
  price: bigint;
  remaining: bigint;
  original: bigint;
  filled: bigint;
  quantityScale: bigint;
  /** Unix seconds. */
  createdAt: number;
}

const NO_ORDERS: RestingOrders = { buyQty: 0n, sellQty: 0n, buyPQ: 0n, buyP2Q: 0n, sellPQ: 0n, sellP2Q: 0n };

const instrumentRank = (order: OpenOrder) =>
  order.instrument.mode === "perpetual" ? Number.NEGATIVE_INFINITY : order.instrument.expirationAt;

/** Perps first, then each futures expiry, each read as a ladder: highest price first, asks above bids. */
export function toOpenOrders(inputs: readonly OrderInput[]): OpenOrder[] {
  return inputs
    .filter((order) => order.remaining > 0n)
    .map(
      (order): OpenOrder => ({
        id: `${order.venue}:${order.id}`,
        venue: order.venue,
        instrument:
          order.venue === "perpetual" || order.expirationAt === undefined
            ? PERPETUAL_INSTRUMENT
            : { mode: "futures", expirationAt: Number(order.expirationAt) },
        isBuy: order.isBuy,
        price: order.price,
        remaining: order.remaining,
        original: order.original,
        filled: order.filled,
        quantityScale: order.quantityScale,
        notional: (order.remaining * order.price) / order.quantityScale,
        createdAt: order.createdAt,
      }),
    )
    .sort(
      (a, b) =>
        instrumentRank(a) - instrumentRank(b) ||
        (a.price === b.price ? Number(a.isBuy) - Number(b.isBuy) : a.price > b.price ? -1 : 1),
    );
}

/**
 * Initial margin the resting books add on top of the positions: IM as it stands
 * less IM with both books emptied, at the same index. Orders are margined as a
 * book (each side's worst fill), so this is the books' share, not a per-order sum.
 */
export function marginHeldByOrders(snapshot: AccountSnapshot, params: MMParams, index: bigint): bigint {
  const withoutOrders: AccountSnapshot = {
    ...snapshot,
    perp: { ...snapshot.perp, orders: NO_ORDERS },
    futures: { ...snapshot.futures, orders: [] },
  };
  const held = imRequired(snapshot, params, index) - imRequired(withoutOrders, params, index);
  return held > 0n ? held : 0n;
}
