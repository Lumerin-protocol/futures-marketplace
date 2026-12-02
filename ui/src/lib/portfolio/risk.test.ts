import { describe, expect, test } from "vitest";
import { imRequired, mmRequired, type AccountSnapshot, type MMParams } from "@hashpower/portfolio-margin";
import { DEFAULT_MARGIN_RATIO_THRESHOLDS, marginRatioPercent } from "../marginRisk";
import type { PortfolioLeg } from "./model";
import { pnlAtMove, SCENARIO_MOVES, shiftPrice, stressTest, summarizeExposure, summarizeRisk, tierRuns } from "./risk";

const usdc = (amount: number) => BigInt(Math.round(amount * 1e6));

const params: MMParams = {
  imSpotShock: 10n ** 17n, // 10%
  mmSpotShock: 5n * 10n ** 16n, // 5%
  tokenDecimals: 6,
  perpQuantityDecimals: 6,
};
const shocks = { imSpotShock: params.imSpotShock, mmSpotShock: params.mmSpotShock };

const noOrders = { buyQty: 0n, sellQty: 0n, buyPQ: 0n, buyP2Q: 0n, sellPQ: 0n, sellP2Q: 0n };
const INDEX = usdc(40);

/** 10 futures contracts long at 38 and 4 perps contracts short at 41, with 300 USDC of collateral. */
const snapshot: AccountSnapshot = {
  user: "0x1111111111111111111111111111111111111111",
  balance: usdc(300),
  accountDebt: 0n,
  index: INDEX,
  perp: { netQty: usdc(-4), entryPrice: usdc(41), orders: noOrders, fundingOwed: 0n },
  futures: {
    positions: [{ expirationAt: 1n, netQuantity: 10n, netEntryValue: usdc(380), settlementPrice: 0n }],
    orders: [],
  },
};

const leg = (overrides: Partial<PortfolioLeg>): PortfolioLeg => ({
  id: "x",
  venue: "futures",
  instrument: { mode: "futures", expirationAt: 1 },
  netQuantity: 1n,
  quantityScale: 1n,
  entryPrice: INDEX,
  markPrice: INDEX,
  isSettled: false,
  exposure: INDEX,
  unrealizedPnl: 0n,
  ...overrides,
});

describe("summarizeExposure", () => {
  test("splits notional and hashrate by direction", () => {
    const summary = summarizeExposure([
      leg({ netQuantity: 10n, exposure: usdc(400) }),
      leg({ venue: "perpetual", netQuantity: usdc(-4), quantityScale: 1_000_000n, exposure: usdc(-160) }),
    ]);
    expect(summary).toEqual({
      long: usdc(400),
      short: usdc(160),
      net: usdc(240),
      gross: usdc(560),
      longHashrate: 10,
      shortHashrate: 4,
      netHashrate: 6,
    });
  });

  test("a settled expiry carries no exposure", () => {
    const summary = summarizeExposure([leg({ netQuantity: 10n, exposure: usdc(400), isSettled: true })]);
    expect(summary.gross).toBe(0n);
    expect(summary.netHashrate).toBe(0);
  });
});

describe("shiftPrice", () => {
  test("moves the index by a fraction, to a basis point", () => {
    expect(shiftPrice(INDEX, 0.01)).toBe(usdc(40.4));
    expect(shiftPrice(INDEX, -0.3)).toBe(usdc(28));
    expect(shiftPrice(INDEX, 0)).toBe(INDEX);
  });
});

describe("pnlAtMove", () => {
  test("a linear book moves by its net contracts times the price change", () => {
    // Net 10 − 4 = 6 contracts; a 1% move on 40 is 0.40 a contract.
    expect(pnlAtMove(snapshot, params, INDEX, 0.01)).toBe(usdc(2.4));
    expect(pnlAtMove(snapshot, params, INDEX, -0.01)).toBe(usdc(-2.4));
  });
});

describe("summarizeRisk", () => {
  test("states the distance to liquidation and the leverage", () => {
    const summary = summarizeRisk({
      legs: [leg({ netQuantity: 10n, exposure: usdc(400) })],
      equity: usdc(200),
      index: INDEX,
      liquidation: { price: usdc(30), direction: "down" },
      alreadyUnderwater: false,
      snapshot,
      params,
    });
    expect(summary.distanceToLiquidation).toBeCloseTo(-0.25);
    expect(summary.leverage).toBeCloseTo(2);
    expect(summary.pnlPerPercent).toBe(usdc(2.4));
  });

  test("states nothing it cannot compute", () => {
    const summary = summarizeRisk({
      legs: [],
      equity: null,
      index: INDEX,
      liquidation: undefined,
      alreadyUnderwater: false,
    });
    expect(summary.liquidationPrice).toBeNull();
    expect(summary.distanceToLiquidation).toBeNull();
    expect(summary.leverage).toBeNull();
    expect(summary.pnlPerPercent).toBeNull();
  });
});

describe("stressTest", () => {
  test("the unmoved row is the account panel's own margin ratio", () => {
    const [row] = stressTest(snapshot, params, INDEX, shocks, DEFAULT_MARGIN_RATIO_THRESHOLDS, [0]);
    const im = imRequired(snapshot, params, INDEX);
    const mm = mmRequired(snapshot, params, INDEX);
    expect(row.ratioPercent).toBe(marginRatioPercent(snapshot.balance, im, mm, shocks));
    expect(row.maintenanceMargin).toBe(mm);
    // Futures +20, perps −(40 − 41) × −4 = +4.
    expect(row.equity).toBe(usdc(324));
  });

  test("each row's PnL change is the move's own sensitivity, zero when unmoved", () => {
    const rows = stressTest(snapshot, params, INDEX, shocks, DEFAULT_MARGIN_RATIO_THRESHOLDS, [0, -0.1, 0.2]);
    expect(rows[0].pnlChange).toBe(0n);
    expect(rows[1].pnlChange).toBe(pnlAtMove(snapshot, params, INDEX, -0.1));
    expect(rows[2].pnlChange).toBe(pnlAtMove(snapshot, params, INDEX, 0.2));
    expect(rows[2].equity - rows[0].equity).toBe(rows[2].pnlChange);
  });

  test("by default covers every whole percent from −50% to +50%, the unmoved row in the middle", () => {
    expect(SCENARIO_MOVES).toHaveLength(101);
    expect(SCENARIO_MOVES[0]).toBe(-0.5);
    expect(SCENARIO_MOVES[50]).toBe(0);
    expect(SCENARIO_MOVES[100]).toBe(0.5);
    const rows = stressTest(snapshot, params, INDEX, shocks, DEFAULT_MARGIN_RATIO_THRESHOLDS);
    expect(rows[37].index).toBe(shiftPrice(INDEX, -0.13));
  });

  test("a leveraged net long becomes liquidatable as the index falls far enough", () => {
    const leveraged = { ...snapshot, balance: usdc(30) };
    const rows = stressTest(leveraged, params, INDEX, shocks, DEFAULT_MARGIN_RATIO_THRESHOLDS, [0, -0.5, -0.9]);
    expect(rows[0].tier).toBe("healthy");
    expect(rows[rows.length - 1].tier).toBe("liquidatable");
    expect(rows[1].equity).toBeLessThan(rows[0].equity);
  });
});

describe("tierRuns", () => {
  const rows = (tiers: string[]) =>
    stressTest(snapshot, params, INDEX, shocks, DEFAULT_MARGIN_RATIO_THRESHOLDS, tiers.map(() => 0)).map((row, i) => ({
      ...row,
      tier: tiers[i] as (typeof row)["tier"],
    }));

  test("merges neighbouring rows in the same tier into index ranges", () => {
    expect(tierRuns(rows(["liquidatable", "danger", "danger", "healthy", "healthy", "healthy", "caution"]))).toEqual([
      { tier: "liquidatable", start: 0, end: 0 },
      { tier: "danger", start: 1, end: 2 },
      { tier: "healthy", start: 3, end: 5 },
      { tier: "caution", start: 6, end: 6 },
    ]);
  });

  test("one tier throughout is one run; no rows, no runs", () => {
    expect(tierRuns(rows(["healthy", "healthy"]))).toEqual([{ tier: "healthy", start: 0, end: 1 }]);
    expect(tierRuns([])).toEqual([]);
  });
});
