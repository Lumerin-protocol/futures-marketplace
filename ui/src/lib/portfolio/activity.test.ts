import { describe, expect, test } from "vitest";
import { classifyTrade, mergeActivity, type TradeInput, toActivityItem } from "./activity";

const usdc = (amount: number) => BigInt(Math.round(amount * 1e6));

const trade = (overrides: Partial<TradeInput>): TradeInput => ({
  id: "0x01",
  venue: "futures",
  expirationAt: 1_797_552_000,
  timestamp: 1_000,
  tradeQuantity: 1n,
  netQuantityAfter: 1n,
  quantityScale: 1n,
  tradePrice: usdc(40),
  tradingFee: 0n,
  liquidationFee: null,
  realizedPnl: 0n,
  isLiquidation: false,
  fillCount: 1,
  transactionHash: "0xabc",
  ...overrides,
});

describe("classifyTrade", () => {
  test("reads the position change off the trade and the net after it", () => {
    expect(classifyTrade(trade({ tradeQuantity: 5n, netQuantityAfter: 5n }))).toBe("opened");
    expect(classifyTrade(trade({ tradeQuantity: 2n, netQuantityAfter: 7n }))).toBe("increased");
    expect(classifyTrade(trade({ tradeQuantity: -3n, netQuantityAfter: 4n }))).toBe("reduced");
    expect(classifyTrade(trade({ tradeQuantity: -4n, netQuantityAfter: 0n }))).toBe("closed");
    expect(classifyTrade(trade({ tradeQuantity: -2n, netQuantityAfter: -2n }))).toBe("opened");
    expect(classifyTrade(trade({ tradeQuantity: 1n, netQuantityAfter: -1n }))).toBe("reduced");
  });

  test("flags forced exits", () => {
    expect(classifyTrade(trade({ tradeQuantity: -4n, netQuantityAfter: 0n, isLiquidation: true }))).toBe("liquidated");
    expect(classifyTrade(trade({ tradeQuantity: -4n, netQuantityAfter: 0n, fillCount: 0 }))).toBe("settled");
  });

  test("perps never settle", () => {
    expect(
      classifyTrade(trade({ venue: "perpetual", tradeQuantity: -4n, netQuantityAfter: 0n, fillCount: undefined })),
    ).toBe("closed");
  });
});

describe("toActivityItem", () => {
  test("nets the realized PnL of every fee the trade paid", () => {
    const item = toActivityItem(
      trade({ realizedPnl: usdc(10), tradingFee: usdc(0.4), liquidationFee: usdc(1), isLiquidation: true }),
    );
    expect(item.fee).toBe(usdc(1.4));
    expect(item.realizedPnl).toBe(usdc(8.6));
    expect(item.instrument).toEqual({ mode: "futures", expirationAt: 1_797_552_000 });
  });

  test("names perps trades by instrument, without an expiry", () => {
    expect(toActivityItem(trade({ venue: "perpetual", expirationAt: undefined })).instrument).toEqual({
      mode: "perpetual",
    });
  });
});

describe("mergeActivity", () => {
  test("merges both venues newest first and keeps the limit", () => {
    const merged = mergeActivity(
      [
        [trade({ id: "a", timestamp: 10 }), trade({ id: "b", timestamp: 30 })],
        [trade({ id: "c", venue: "perpetual", timestamp: 20 })],
      ],
      2,
    );
    expect(merged.map((item) => item.id)).toEqual(["futures:b", "perpetual:c"]);
  });
});
