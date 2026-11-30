import { describe, expect, test } from "vitest";
import { windowCutoffSeconds } from "../portfolioPnl";
import { DEFAULT_PORTFOLIO_PERIOD, parsePortfolioPeriod, periodStart, sampleTimes } from "./periods";

const DAY = 86_400;
const NOW = Date.UTC(2026, 10, 29, 15, 49, 12);

describe("parsePortfolioPeriod", () => {
  test("reads the four supported periods", () => {
    expect(parsePortfolioPeriod("7d")).toBe("7d");
    expect(parsePortfolioPeriod("30d")).toBe("30d");
    expect(parsePortfolioPeriod("90d")).toBe("90d");
    expect(parsePortfolioPeriod("ytd")).toBe("ytd");
  });

  test("falls back to the default for anything else, including an all-time range", () => {
    expect(parsePortfolioPeriod(null)).toBe(DEFAULT_PORTFOLIO_PERIOD);
    expect(parsePortfolioPeriod("all")).toBe(DEFAULT_PORTFOLIO_PERIOD);
    expect(parsePortfolioPeriod("1y")).toBe(DEFAULT_PORTFOLIO_PERIOD);
  });
});

describe("periodStart", () => {
  test("30D starts where the trading page's 30-day header does", () => {
    expect(periodStart("30d", NOW)).toBe(windowCutoffSeconds(NOW));
  });

  test("rolling periods start on the hour", () => {
    const hour = Date.UTC(2026, 10, 29, 15, 0, 0) / 1000;
    expect(periodStart("7d", NOW)).toBe(hour - 7 * DAY);
    expect(periodStart("90d", NOW)).toBe(hour - 90 * DAY);
  });

  test("YTD starts at midnight UTC on 1 January", () => {
    expect(periodStart("ytd", NOW)).toBe(Date.UTC(2026, 0, 1) / 1000);
  });

  test("holds still within an hour, so it can key a query", () => {
    const topOfHour = Date.UTC(2026, 10, 29, 15, 0, 0);
    expect(periodStart("7d", topOfHour + 59 * 60_000)).toBe(periodStart("7d", topOfHour));
  });
});

describe("sampleTimes", () => {
  test("30D samples the start and then every UTC midnight before now", () => {
    const times = sampleTimes("30d", NOW);
    expect(times[0]).toBe(periodStart("30d", NOW));
    expect(times[1]).toBe(Date.UTC(2026, 9, 31) / 1000);
    expect(times[times.length - 1]).toBe(Date.UTC(2026, 10, 29) / 1000);
    expect(times).toHaveLength(31);
  });

  test("every sample is before now and strictly increasing", () => {
    for (const period of ["7d", "30d", "90d", "ytd"] as const) {
      const times = sampleTimes(period, NOW);
      expect(times[times.length - 1]).toBeLessThan(NOW / 1000);
      for (let i = 1; i < times.length; i++) expect(times[i]).toBeGreaterThan(times[i - 1]);
    }
  });

  test("long periods are thinned so the request stays small", () => {
    const ytd = sampleTimes("ytd", NOW);
    expect(ytd[1] - ytd[0]).toBe(7 * DAY);
    expect(ytd.length).toBeLessThanOrEqual(53);
    expect(sampleTimes("90d", NOW).length).toBeLessThanOrEqual(32);
  });
});
