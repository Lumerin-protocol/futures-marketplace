import { describe, expect, test } from "vitest";
import { sumUnrealizedPnl } from "../portfolioPnl";
import { type LegInput, toPortfolioLegs } from "./legs";

/** Whole USDC at the payment token's 6 decimals. */
const usdc = (amount: number) => BigInt(Math.round(amount * 1e6));

const EXPIRY_A = 1_797_552_000n;
const EXPIRY_B = 1_800_144_000n;

const futures = (contracts: number, entry: number, expirationAt: bigint, settlementPrice?: number): LegInput => ({
  netQuantity: BigInt(contracts),
  entryPrice: usdc(entry),
  quantityScale: 1n,
  settlementPrice: settlementPrice === undefined ? null : usdc(settlementPrice),
  expirationAt,
});

const perps = (contracts: number, entry: number): LegInput => ({
  netQuantity: usdc(contracts),
  entryPrice: usdc(entry),
  quantityScale: 1_000_000n,
  settlementPrice: null,
});

const index = usdc(40);

describe("toPortfolioLegs", () => {
  test("values perps at its own mark and each expiry at its range for the side held", () => {
    const markRanges = new Map([[EXPIRY_A, { low: usdc(20), high: usdc(40) }]]);
    const legs = toPortfolioLegs(
      { perps: [perps(2, 38)], futures: [futures(3, 21, EXPIRY_A), futures(-1, 41, EXPIRY_A)] },
      { index, perpsMark: usdc(39), markRanges },
    );
    expect(legs.map((leg) => leg.markPrice)).toEqual([usdc(39), usdc(20), usdc(40)]);
    expect(legs[0].unrealizedPnl).toBe(usdc(2));
    expect(legs[1].unrealizedPnl).toBe(usdc(-3));
    expect(legs[2].unrealizedPnl).toBe(usdc(1));
  });

  test("falls back to the index where no mark has loaded", () => {
    const [leg] = toPortfolioLegs({ perps: [], futures: [futures(1, 35, EXPIRY_A)] }, { index });
    expect(leg.markPrice).toBe(index);
  });

  test("a pinned settlement price freezes the leg and marks it settled", () => {
    const [leg] = toPortfolioLegs({ perps: [], futures: [futures(2, 30, EXPIRY_A, 33)] }, { index });
    expect(leg.isSettled).toBe(true);
    expect(leg.markPrice).toBe(usdc(33));
    expect(leg.unrealizedPnl).toBe(usdc(6));
  });

  test("lists perps first, then futures by expiry, and drops flat legs", () => {
    const legs = toPortfolioLegs(
      { perps: [perps(0, 0)], futures: [futures(1, 40, EXPIRY_B), futures(0, 40, EXPIRY_A), futures(-2, 40, EXPIRY_A)] },
      { index },
    );
    expect(legs.map((leg) => leg.id)).toEqual([EXPIRY_A.toString(), EXPIRY_B.toString()]);
    expect(legs[0].instrument).toEqual({ mode: "futures", expirationAt: Number(EXPIRY_A) });
  });

  test("rows add up to the header's unrealized PnL, perps drift included", () => {
    const drift = usdc(0.75);
    const legs = toPortfolioLegs(
      { perps: [perps(1.5, 41)], futures: [futures(4, 38, EXPIRY_A), futures(-2, 43, EXPIRY_B)] },
      { index, perpsMark: usdc(40.5), perpsPendingDrift: drift },
    );
    const header =
      sumUnrealizedPnl(
        legs.map((leg) => ({
          netQuantity: leg.netQuantity,
          entryPrice: leg.entryPrice,
          markPrice: leg.markPrice,
          quantityScale: leg.quantityScale,
        })),
      ) + drift;
    expect(legs.reduce((sum, leg) => sum + leg.unrealizedPnl, 0n)).toBe(header);
  });

  test("exposure is signed notional at the mark", () => {
    const legs = toPortfolioLegs({ perps: [perps(2.5, 40)], futures: [futures(-3, 40, EXPIRY_A)] }, { index });
    expect(legs.map((leg) => leg.exposure)).toEqual([usdc(100), usdc(-120)]);
  });
});
