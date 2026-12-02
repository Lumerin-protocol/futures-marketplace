import { describe, expect, test } from "vitest";
import { imRequired, type AccountSnapshot, type MMParams } from "@hashpower/portfolio-margin";
import { marginHeldByOrders, type OrderInput, toOpenOrders } from "./orders";

const usdc = (amount: number) => BigInt(Math.round(amount * 1e6));
const PERPS_SCALE = 1_000_000n;

const order = (overrides: Partial<OrderInput>): OrderInput => ({
  id: "o",
  venue: "perpetual",
  isBuy: true,
  price: usdc(40),
  remaining: 5n * PERPS_SCALE,
  original: 5n * PERPS_SCALE,
  filled: 0n,
  quantityScale: PERPS_SCALE,
  createdAt: 1_000,
  ...overrides,
});

describe("toOpenOrders", () => {
  test("values each order at its own price", () => {
    const [row] = toOpenOrders([order({ remaining: 3n * PERPS_SCALE, price: usdc(42.5) })]);
    expect(row.notional).toBe(usdc(127.5));
    expect(row.instrument).toEqual({ mode: "perpetual" });
  });

  test("drops orders with nothing left resting", () => {
    expect(toOpenOrders([order({ remaining: 0n })])).toEqual([]);
  });

  test("perps first, then expiries in order, each as a ladder: highest price first, asks above bids", () => {
    const rows = toOpenOrders([
      order({ id: "f2", venue: "futures", expirationAt: 200n, quantityScale: 1n, remaining: 1n }),
      order({ id: "bid", price: usdc(39) }),
      order({ id: "ask", isBuy: false, price: usdc(41) }),
      order({ id: "f1", venue: "futures", expirationAt: 100n, quantityScale: 1n, remaining: 1n }),
      order({ id: "tieBid", price: usdc(41) }),
    ]);
    expect(rows.map((row) => row.id)).toEqual([
      "perpetual:ask",
      "perpetual:tieBid",
      "perpetual:bid",
      "futures:f1",
      "futures:f2",
    ]);
  });
});

describe("marginHeldByOrders", () => {
  const params: MMParams = {
    imSpotShock: 10n ** 17n,
    mmSpotShock: 5n * 10n ** 16n,
    tokenDecimals: 6,
    perpQuantityDecimals: 6,
  };
  const INDEX = usdc(40);
  const noOrders = { buyQty: 0n, sellQty: 0n, buyPQ: 0n, buyP2Q: 0n, sellPQ: 0n, sellP2Q: 0n };
  const base: AccountSnapshot = {
    user: "0x1111111111111111111111111111111111111111",
    balance: usdc(500),
    accountDebt: 0n,
    index: INDEX,
    perp: { netQty: 2n * PERPS_SCALE, entryPrice: usdc(39), orders: noOrders, fundingOwed: 0n },
    futures: { positions: [], orders: [] },
  };

  test("is zero without resting orders", () => {
    expect(marginHeldByOrders(base, params, INDEX)).toBe(0n);
  });

  test("is the initial margin a resting bid adds to the position's", () => {
    const qty = 10n * PERPS_SCALE;
    const price = usdc(38);
    const withBid: AccountSnapshot = {
      ...base,
      perp: { ...base.perp, orders: { ...noOrders, buyQty: qty, buyPQ: price * qty, buyP2Q: price * price * qty } },
    };
    const held = marginHeldByOrders(withBid, params, INDEX);
    expect(held).toBeGreaterThan(0n);
    expect(held).toBe(imRequired(withBid, params, INDEX) - imRequired(base, params, INDEX));
  });
});
