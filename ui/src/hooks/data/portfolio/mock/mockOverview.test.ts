import { describe, expect, test } from "vitest";
import { PORTFOLIO_PERIODS } from "../../../../lib/portfolio/periods";
import { buildMockOverview } from "./mockOverview";

const NOW = Date.UTC(2026, 10, 29, 15, 0, 0);

describe("buildMockOverview", () => {
  test.each(PORTFOLIO_PERIODS)("%s: the cumulative series runs from zero to the period's net figure", (period) => {
    const pnl = buildMockOverview(period, NOW).pnl.data;
    expect(pnl).not.toBeNull();
    if (!pnl) return;
    expect(pnl.series[0].value).toBe(0n);
    expect(pnl.series[pnl.series.length - 1].value).toBe(pnl.total.net);
    for (let i = 1; i < pnl.series.length; i++) expect(pnl.series[i].time).toBeGreaterThan(pnl.series[i - 1].time);
  });

  test("the positions add up to the account's unrealized PnL, and equity to collateral plus it", () => {
    const { account, legs } = buildMockOverview("30d", NOW);
    const total = (legs.data ?? []).reduce((sum, leg) => sum + leg.unrealizedPnl, 0n);
    expect(account.data?.unrealizedPnl).toBe(total);
    expect(account.data?.equity).toBe((account.data?.collateral ?? 0n) + total);
  });

  test("a net long account's liquidation level is below the index", () => {
    const risk = buildMockOverview("30d", NOW).risk.data;
    expect(risk?.liquidationDirection).toBe("down");
    expect(risk?.liquidationPrice ?? 0n).toBeLessThan(risk?.index ?? 0n);
    expect(risk?.exposure.netHashrate).toBe(90);
  });

  test("activity is the newest trades first", () => {
    const activity = buildMockOverview("7d", NOW).activity.data ?? [];
    expect(activity).toHaveLength(8);
    for (let i = 1; i < activity.length; i++) expect(activity[i].time).toBeLessThanOrEqual(activity[i - 1].time);
  });

  test.each(PORTFOLIO_PERIODS)("%s: the funding settlements add up to the period's funding figure", (period) => {
    const { funding, pnl } = buildMockOverview(period, NOW);
    const events = funding.data ?? [];
    expect(events.length).toBeGreaterThan(0);
    expect(events.reduce((sum, event) => sum + event.amount, 0n)).toBe(pnl.data?.total.funding);
    const start = pnl.data?.start ?? 0;
    for (const event of events) expect(event.time).toBeGreaterThanOrEqual(start);
  });

  test("is deterministic", () => {
    expect(buildMockOverview("ytd", NOW).pnl.data?.total).toEqual(buildMockOverview("ytd", NOW).pnl.data?.total);
  });
});
