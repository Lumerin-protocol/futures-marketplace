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

  test.each(PORTFOLIO_PERIODS)("%s: closed positions all closed inside the period, each netting fees and funding", (period) => {
    const { closed, pnl } = buildMockOverview(period, NOW);
    const positions = closed.data ?? [];
    const start = pnl.data?.start ?? 0;
    expect(positions.length).toBeGreaterThan(0);
    for (const position of positions) {
      expect(position.closedAt).toBeGreaterThanOrEqual(start);
      expect(position.openedAt).toBeLessThanOrEqual(position.closedAt);
      expect(position.net).toBe(position.realizedPnl - position.fees + position.funding);
      expect(position.isLong).not.toBeNull();
    }
  });

  test("each closed position's price PnL is its size times the move from entry to exit", () => {
    for (const position of buildMockOverview("ytd", NOW).closed.data ?? []) {
      const side = position.isLong ? 1n : -1n;
      const expected = ((position.exitPrice - position.entryPrice) * position.size * side) / position.quantityScale;
      const drift = position.realizedPnl - expected;
      // Only the rounding of the two average prices separates them.
      const tolerance = (10n * position.size) / position.quantityScale + 10n;
      expect(drift < 0n ? -drift : drift).toBeLessThanOrEqual(tolerance);
    }
  });

  test("the unmoved scenario is the account strip's own equity, margin ratio and tier", () => {
    const { account, scenarios } = buildMockOverview("30d", NOW);
    const unmoved = (scenarios.data ?? []).find((row) => row.move === 0);
    expect(unmoved?.equity).toBe(account.data?.equity);
    expect(unmoved?.ratioPercent).toBe(account.data?.ratioPercent);
    expect(unmoved?.tier).toBe(account.data?.tier);
    expect(unmoved?.pnlChange).toBe(0n);
  });

  test("the resting orders hold initial margin, and the strip's IM includes it", () => {
    const { account, orders } = buildMockOverview("30d", NOW);
    expect(orders.data?.orders).toHaveLength(4);
    const held = orders.data?.marginHeld ?? 0n;
    expect(held).toBeGreaterThan(0n);
    expect(held).toBeLessThan(account.data?.initialMargin ?? 0n);
  });

  test("is deterministic", () => {
    expect(buildMockOverview("ytd", NOW).pnl.data?.total).toEqual(buildMockOverview("ytd", NOW).pnl.data?.total);
  });
});
