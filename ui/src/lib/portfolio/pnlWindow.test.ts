import { describe, expect, test } from "vitest";
import { realizedPnlAfterFees, realizedPnlSinceBaseline } from "../portfolioPnl";
import { buildPnlWindow, type VenuePnlInputs } from "./pnlWindow";

const usdc = (amount: number) => BigInt(Math.round(amount * 1e6));

const T0 = 1_000_000;
const DAY = 86_400;
const TIMES = [T0, T0 + DAY, T0 + 2 * DAY];
const NOW = T0 + 2 * DAY + 3_600;

const futures: VenuePnlInputs = {
  venue: "futures",
  // 50 realized before the period, 30 more in it.
  lifetimeRealized: usdc(80),
  samples: [usdc(50), usdc(60), usdc(70)],
  fees: [
    { timestamp: T0 + 100, amount: usdc(1) },
    { timestamp: T0 + DAY + 100, amount: usdc(2) },
  ],
  funding: [],
};

const perps: VenuePnlInputs = {
  venue: "perpetual",
  lifetimeRealized: usdc(-10),
  samples: [null, null, usdc(-4)],
  fees: [{ timestamp: T0 + 2 * DAY + 10, amount: usdc(0.5) }],
  funding: [
    { timestamp: T0 + 10, amount: usdc(3) },
    { timestamp: T0 + 2 * DAY + 20, amount: usdc(-1) },
  ],
};

describe("buildPnlWindow", () => {
  test("realized is the lifetime total less the baseline carried into the period", () => {
    const window = buildPnlWindow("30d", TIMES, NOW, [futures]);
    expect(window.total).toEqual({ realized: usdc(30), fees: usdc(3), funding: 0n, net: usdc(27) });
  });

  test("matches the trading header's window formula", () => {
    const window = buildPnlWindow("30d", TIMES, NOW, [futures, perps]);
    const header =
      realizedPnlAfterFees(realizedPnlSinceBaseline(usdc(80), usdc(50)), usdc(3)) +
      realizedPnlAfterFees(realizedPnlSinceBaseline(usdc(-10), null), usdc(0.5)) +
      (usdc(3) - usdc(1));
    expect(window.total.net).toBe(header);
  });

  test("the series starts at zero and ends at the period's net figure", () => {
    const window = buildPnlWindow("30d", TIMES, NOW, [futures, perps]);
    expect(window.series[0]).toEqual({ time: T0, value: 0n });
    expect(window.series[window.series.length - 1]).toEqual({ time: NOW, value: window.total.net });
  });

  test("books fees and funding when they were paid", () => {
    const window = buildPnlWindow("30d", TIMES, NOW, [futures, perps]);
    // Day 1: futures +10 realized, -1 fee; perps +3 funding, nothing realized yet.
    expect(window.series[1].value).toBe(usdc(10 - 1 + 3));
    // Day 2: futures +20, -3 fees; perps -4 realized, +3 funding.
    expect(window.series[2].value).toBe(usdc(20 - 3 - 4 + 3));
  });

  test("an account that never traded a venue contributes zero for it", () => {
    const never: VenuePnlInputs = { venue: "perpetual", lifetimeRealized: null, samples: [null, null, null], fees: [], funding: [] };
    const window = buildPnlWindow("7d", TIMES, NOW, [futures, never]);
    expect(window.perVenue.perpetual).toEqual({ realized: 0n, fees: 0n, funding: 0n, net: 0n });
    expect(window.total.net).toBe(usdc(27));
  });

  test("splits the total per venue", () => {
    const window = buildPnlWindow("30d", TIMES, NOW, [futures, perps]);
    expect(window.perVenue.futures?.net).toBe(usdc(27));
    expect(window.perVenue.perpetual).toEqual({
      realized: usdc(-10),
      fees: usdc(0.5),
      funding: usdc(2),
      net: usdc(-8.5),
    });
  });
});
