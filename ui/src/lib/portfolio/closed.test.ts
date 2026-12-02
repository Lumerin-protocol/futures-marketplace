import { describe, expect, test } from "vitest";
import { type SessionInput, summarizePerformance, toClosedPosition } from "./closed";
import type { ClosedPosition } from "./model";

const usdc = (amount: number) => BigInt(Math.round(amount * 1e6));

const session = (overrides: Partial<SessionInput>): SessionInput => ({
  id: "s",
  venue: "perpetual",
  entryPrice: usdc(30),
  closePrice: usdc(31),
  maxQuantity: 2_000_000n,
  liquidatedQuantity: 0n,
  realizedPnl: usdc(2),
  tradingFees: usdc(0.1),
  liquidationFees: 0n,
  fundingFees: usdc(-0.05),
  openedAt: 1_000,
  lastTradeAt: 4_600,
  openingQuantity: 2_000_000n,
  quantityScale: 1_000_000n,
  ...overrides,
});

describe("toClosedPosition", () => {
  test("nets price PnL with fees and funding", () => {
    const position = toClosedPosition(session({}));
    expect(position.net).toBe(usdc(2 - 0.1 - 0.05));
    expect(position.fees).toBe(usdc(0.1));
    expect(position.funding).toBe(usdc(-0.05));
  });

  test("adds the liquidation fees the session's own total leaves out", () => {
    const position = toClosedPosition(session({ liquidatedQuantity: 1n, liquidationFees: usdc(0.6), realizedPnl: usdc(-5) }));
    expect(position.liquidated).toBe(true);
    expect(position.fees).toBe(usdc(0.7));
    expect(position.net).toBe(usdc(-5 - 0.7 - 0.05));
  });

  test("takes the side from the opening trade", () => {
    expect(toClosedPosition(session({ openingQuantity: -3n })).isLong).toBe(false);
    expect(toClosedPosition(session({ openingQuantity: 3n })).isLong).toBe(true);
    expect(toClosedPosition(session({ openingQuantity: null })).isLong).toBeNull();
  });

  test("a futures position closing at or after its expiry was settled; perps never are", () => {
    const futures = { venue: "futures" as const, expirationAt: 5_000n, fundingFees: undefined };
    expect(toClosedPosition(session({ ...futures, lastTradeAt: 5_006 })).settled).toBe(true);
    expect(toClosedPosition(session({ ...futures, lastTradeAt: 4_999 })).settled).toBe(false);
    expect(toClosedPosition(session({ ...futures, lastTradeAt: 5_006 })).instrument).toEqual({
      mode: "futures",
      expirationAt: 5_000,
    });
    expect(toClosedPosition(session({ lastTradeAt: 9_999 })).settled).toBe(false);
  });

  test("futures carry no funding", () => {
    expect(toClosedPosition(session({ venue: "futures", expirationAt: 9_000n, fundingFees: undefined })).funding).toBe(0n);
  });
});

const closed = (id: string, net: number, closedAt: number, heldSeconds = 3_600): ClosedPosition =>
  toClosedPosition(
    session({
      id,
      realizedPnl: usdc(net),
      tradingFees: 0n,
      fundingFees: 0n,
      openedAt: closedAt - heldSeconds,
      lastTradeAt: closedAt,
    }),
  );

describe("summarizePerformance", () => {
  test("a win is net PnL above zero; break-even counts against the win rate", () => {
    const summary = summarizePerformance([closed("a", 3, 100), closed("b", -1, 200), closed("c", 0, 300), closed("d", 1, 400)]);
    expect(summary.wins).toBe(2);
    expect(summary.losses).toBe(1);
    expect(summary.winRate).toBe(0.5);
    expect(summary.net).toBe(usdc(3));
  });

  test("averages, profit factor, best and worst", () => {
    const summary = summarizePerformance([closed("a", 3, 100), closed("b", -1, 200), closed("c", -3, 300), closed("d", 1, 400)]);
    expect(summary.avgWin).toBe(usdc(2));
    expect(summary.avgLoss).toBe(usdc(-2));
    expect(summary.profitFactor).toBe(1);
    expect(summary.best?.id).toBe("perpetual:a");
    expect(summary.worst?.id).toBe("perpetual:c");
  });

  test("lists the newest close first and averages the holding time", () => {
    const summary = summarizePerformance([closed("a", 1, 100, 60), closed("b", 1, 300, 180)]);
    expect(summary.positions.map((position) => position.id)).toEqual(["perpetual:b", "perpetual:a"]);
    expect(summary.avgHoldSeconds).toBe(120);
  });

  test("wins without losses make the profit factor infinite", () => {
    expect(summarizePerformance([closed("a", 1, 100)]).profitFactor).toBe(Number.POSITIVE_INFINITY);
  });

  test("nothing closed leaves every ratio empty", () => {
    const summary = summarizePerformance([]);
    expect(summary.winRate).toBeNull();
    expect(summary.profitFactor).toBeNull();
    expect(summary.avgWin).toBeNull();
    expect(summary.avgLoss).toBeNull();
    expect(summary.best).toBeNull();
    expect(summary.avgHoldSeconds).toBeNull();
  });
});
