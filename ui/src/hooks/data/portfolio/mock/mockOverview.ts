/**
 * Fixtures for the portfolio page's mock mode (`REACT_APP_PORTFOLIO_MOCK`).
 *
 * Only the inputs are invented: three open positions, a collateral balance and
 * about a year of trades. Every figure is then produced by the functions the live
 * page uses (the margin model, `toPortfolioLegs`, `buildPnlWindow`,
 * `mergeActivity`), so mock mode exercises the real arithmetic. Delete this folder
 * to remove mock mode (see `usePortfolioOverview`).
 */
import { imRequired, mmRequired, type AccountSnapshot, type MMParams } from "@hashpower/portfolio-margin";
import { deriveMarginFigures, marginTier, thresholdsFromShocks } from "../../../../lib/marginRisk";
import { mergeActivity, type TradeInput } from "../../../../lib/portfolio/activity";
import { type LegInput, toPortfolioLegs } from "../../../../lib/portfolio/legs";
import type {
  FundingEvent,
  Loadable,
  PortfolioOverview,
  PortfolioPeriod,
  PortfolioVenue,
} from "../../../../lib/portfolio/model";
import { sampleTimes } from "../../../../lib/portfolio/periods";
import { buildPnlWindow, type VenuePnlInputs } from "../../../../lib/portfolio/pnlWindow";
import { summarizeRisk } from "../../../../lib/portfolio/risk";
import { pickLiquidationLevel, solveLiquidationThresholds } from "../../../../lib/portfolioMargin";

const DAY = 86_400;
const EXPIRY_INTERVAL = 30 * DAY;
const PERPS_SCALE = 1_000_000n;
/** How far back the mock "indexers" reach: enough for YTD on any date. */
const HISTORY_DAYS = 400;
const RECENT_ACTIVITY_LIMIT = 8;

const usdc = (amount: number): bigint => BigInt(Math.round(amount * 1e6));

export const MOCK_ADDRESS = "0x000000000000000000000000000000000000dEaD" as const;

const PARAMS: MMParams = {
  imSpotShock: 10n ** 17n, // 10%, the shipped engine shocks
  mmSpotShock: 5n * 10n ** 16n, // 5%
  tokenDecimals: 6,
  perpQuantityDecimals: 6,
};
const SHOCKS = { imSpotShock: PARAMS.imSpotShock, mmSpotShock: PARAMS.mmSpotShock };
const INDEX_USDC = 46.2;
const INDEX = usdc(INDEX_USDC);
const COLLATERAL = usdc(1_460);
const NO_ORDERS = { buyQty: 0n, sellQty: 0n, buyPQ: 0n, buyP2Q: 0n, sellPQ: 0n, sellP2Q: 0n };

const ready = <T>(data: T): Loadable<T> => ({ data, isLoading: false, isRefreshing: false, isError: false });

/** Deterministic, so the fixture is the same on every render and in tests. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Long perps, long the front expiry, short the next one. */
function mockPositions(nowSeconds: number): { futures: LegInput[]; perps: LegInput[] } {
  const front = BigInt(Math.floor(nowSeconds / DAY) * DAY + 23 * DAY);
  return {
    perps: [{ netQuantity: 60n * PERPS_SCALE, entryPrice: usdc(44.1), quantityScale: PERPS_SCALE, settlementPrice: null }],
    futures: [
      { netQuantity: 40n, entryPrice: usdc(45.3), quantityScale: 1n, settlementPrice: null, expirationAt: front },
      {
        netQuantity: -10n,
        entryPrice: usdc(47.8),
        quantityScale: 1n,
        settlementPrice: null,
        expirationAt: front + BigInt(EXPIRY_INTERVAL),
      },
    ],
  };
}

function mockSnapshot(positions: { futures: LegInput[]; perps: LegInput[] }): AccountSnapshot {
  const perp = positions.perps[0];
  return {
    user: MOCK_ADDRESS,
    balance: COLLATERAL,
    accountDebt: 0n,
    index: INDEX,
    perp: {
      netQty: perp.netQuantity,
      entryPrice: perp.entryPrice,
      orders: NO_ORDERS,
      fundingOwed: 0n,
      mark: INDEX,
      pendingDrift: 0n,
    },
    futures: {
      positions: positions.futures.map((leg) => ({
        expirationAt: leg.expirationAt ?? 0n,
        netQuantity: leg.netQuantity,
        netEntryValue: leg.netQuantity * leg.entryPrice,
        settlementPrice: 0n,
        low: INDEX,
        high: INDEX,
      })),
      orders: [],
    },
  };
}

const CYCLE = ["opened", "increased", "reduced", "closed"] as const;

/**
 * About a year of trades on one venue: open, add, reduce, close, then the same the
 * other way round, with a mild edge so the curve trends up through drawdowns.
 * Cycles are counted back from today so the newest trades open and add to the long
 * positions `mockPositions` holds, and prices drift into today's index.
 * Returns the trades and the funding each perps trade settled.
 */
function mockTrades(
  venue: PortfolioVenue,
  nowSeconds: number,
  frontExpiry: number,
  seed: number,
): { trades: TradeInput[]; funding: FundingEvent[] } {
  const rng = mulberry32(seed);
  const isPerps = venue === "perpetual";
  const scale = isPerps ? PERPS_SCALE : 1n;
  const trades: TradeInput[] = [];
  const funding: FundingEvent[] = [];

  const tradingDays: number[] = [];
  for (let daysAgo = HISTORY_DAYS; daysAgo >= 0; daysAgo--) {
    if (rng() <= (isPerps ? 0.7 : 0.55)) tradingDays.push(daysAgo);
  }

  for (const [index, daysAgo] of tradingDays.entries()) {
    const dayStart = Math.floor(nowSeconds / DAY) * DAY - daysAgo * DAY;
    const timestamp = Math.min(dayStart + Math.floor((6 + rng() * 14) * 3_600), nowSeconds - 600);
    if (timestamp < nowSeconds - HISTORY_DAYS * DAY) continue;

    // Newest first the kinds run increased, opened, closed, reduced, increased, …
    const fromNewest = tradingDays.length - 1 - index;
    const kind = CYCLE[(((1 - fromNewest) % CYCLE.length) + CYCLE.length) % CYCLE.length];
    const direction = Math.floor((fromNewest + 2) / CYCLE.length) % 2 === 0 ? 1n : -1n;
    const step = index + 1;

    const contracts = BigInt(5 + Math.floor(rng() * (isPerps ? 30 : 20)));
    const quantity = contracts * scale;
    const price = usdc(INDEX_USDC - 5 * Math.sin(daysAgo / 40) + (rng() - 0.5) * 2);
    const closes = kind === "reduced" || kind === "closed";
    const tradeQuantity = closes ? -direction * quantity : direction * quantity;
    const netQuantityAfter =
      kind === "opened" || kind === "reduced" ? direction * quantity : kind === "increased" ? direction * 2n * quantity : 0n;
    const isTaker = rng() < 0.7;
    const tradingFee = isTaker ? (contracts * price) / 1_000n : 0n;
    const isLiquidation = isPerps && kind === "closed" && step % 23 === 0;
    const isSettlement = !isPerps && kind === "closed" && step % 9 === 0;
    const expiryOffset = Math.ceil((timestamp - frontExpiry) / EXPIRY_INTERVAL) * EXPIRY_INTERVAL;

    const trade: TradeInput = {
      id: `0x${venue === "futures" ? "f" : "a"}${step.toString(16).padStart(6, "0")}`,
      venue,
      expirationAt: isPerps ? undefined : frontExpiry + expiryOffset,
      timestamp,
      tradeQuantity,
      netQuantityAfter,
      quantityScale: scale,
      tradePrice: price,
      tradingFee: isSettlement ? 0n : tradingFee,
      liquidationFee: isLiquidation ? (contracts * price * 2n) / 100n : null,
      realizedPnl: closes ? usdc(Math.round((rng() - 0.4) * 6_000) / 100) : 0n,
      isLiquidation,
      fillCount: isPerps ? undefined : isSettlement ? 0 : 1,
      transactionHash: `0x${Math.floor(rng() * 2 ** 52).toString(16).padStart(13, "0")}${step.toString(16).padStart(51, "0")}`,
    };
    trades.push(trade);
    // Funding settles in the trade's transaction, before the position changes, so a
    // trade opening from flat settles none.
    if (isPerps && kind !== "opened") {
      funding.push({
        id: `${trade.id}-funding`,
        time: timestamp,
        amount: usdc(Math.round((rng() - 0.42) * 300) / 100),
        txHash: trade.transactionHash,
      });
    }
  }

  return { trades, funding };
}

/** What the venue's subgraph would answer for these sample times. */
function venueInputs(
  venue: PortfolioVenue,
  trades: readonly TradeInput[],
  funding: readonly FundingEvent[],
  times: readonly number[],
): VenuePnlInputs {
  const start = times[0];
  const runningTotalBefore = (time: number): bigint | null => {
    const before = trades.filter((trade) => trade.timestamp < time);
    return before.length === 0 ? null : before.reduce((sum, trade) => sum + trade.realizedPnl, 0n);
  };
  return {
    venue,
    lifetimeRealized: trades.length === 0 ? null : trades.reduce((sum, trade) => sum + trade.realizedPnl, 0n),
    samples: times.map(runningTotalBefore),
    fees: trades
      .filter((trade) => trade.timestamp >= start && (trade.tradingFee !== 0n || trade.liquidationFee !== null))
      .map((trade) => ({ timestamp: trade.timestamp, amount: trade.tradingFee + (trade.liquidationFee ?? 0n) })),
    funding: funding
      .filter((event) => event.time >= start)
      .map((event) => ({ timestamp: event.time, amount: event.amount })),
  };
}

/** The whole Overview for `period`, as of `nowMs`. */
export function buildMockOverview(period: PortfolioPeriod, nowMs: number): PortfolioOverview {
  const nowSeconds = Math.floor(nowMs / 1000);
  const positions = mockPositions(nowSeconds);
  const snapshot = mockSnapshot(positions);
  const markRanges = new Map(positions.futures.map((leg) => [leg.expirationAt ?? 0n, { low: INDEX, high: INDEX }]));

  const legs = toPortfolioLegs(positions, { index: INDEX, perpsMark: INDEX, markRanges });
  const unrealizedPerVenue: Partial<Record<PortfolioVenue, bigint>> = {};
  for (const leg of legs) unrealizedPerVenue[leg.venue] = (unrealizedPerVenue[leg.venue] ?? 0n) + leg.unrealizedPnl;
  const unrealizedPnl = legs.reduce((sum, leg) => sum + leg.unrealizedPnl, 0n);
  const unrealizedLossTerm = legs
    .map((leg) => leg.venue)
    .filter((venue, i, all) => all.indexOf(venue) === i)
    .reduce((sum, venue) => {
      const pnl = unrealizedPerVenue[venue] ?? 0n;
      return sum + (pnl < 0n ? -pnl : 0n);
    }, 0n);

  const im = imRequired(snapshot, PARAMS, INDEX);
  const mm = mmRequired(snapshot, PARAMS, INDEX);
  const figures = deriveMarginFigures({
    balance: COLLATERAL,
    im,
    mm,
    netUnrealizedPnl: unrealizedPnl,
    unrealizedLossTerm,
    shocks: SHOCKS,
  });
  const thresholds = solveLiquidationThresholds(snapshot, PARAMS, INDEX);
  const liquidation = pickLiquidationLevel(snapshot, PARAMS, thresholds, INDEX);

  const frontExpiry = Number(positions.futures[0].expirationAt ?? 0n);
  const futures = mockTrades("futures", nowSeconds, frontExpiry, 7);
  const perps = mockTrades("perpetual", nowSeconds, frontExpiry, 11);
  const times = sampleTimes(period, nowMs);
  const historyStart = nowSeconds - HISTORY_DAYS * DAY;

  return {
    account: ready({
      collateral: COLLATERAL,
      equity: figures.equity,
      available: figures.available,
      initialMargin: im,
      marginUsed: figures.marginUsed,
      maintenanceMargin: mm,
      ratioPercent: figures.ratioPercent,
      tier: marginTier(figures.ratioPercent, thresholdsFromShocks(SHOCKS)),
      belowIM: figures.belowIM,
      accountDebt: 0n,
      unrealizedPnl,
      unrealizedPerVenue,
      unsettledFunding: usdc(0.42),
    }),
    legs: ready(legs),
    risk: ready(
      summarizeRisk({
        legs,
        equity: figures.equity,
        index: INDEX,
        liquidation,
        alreadyUnderwater: thresholds.alreadyUnderwater,
        snapshot,
        params: PARAMS,
      }),
    ),
    pnl: ready(
      buildPnlWindow(period, times, nowSeconds, [
        venueInputs("futures", futures.trades, futures.funding, times),
        venueInputs("perpetual", perps.trades, perps.funding, times),
      ]),
    ),
    activity: ready(mergeActivity([futures.trades, perps.trades], RECENT_ACTIVITY_LIMIT)),
    funding: ready(perps.funding.filter((event) => event.time >= times[0])),
    coverage: { since: { futures: historyStart, perpetual: historyStart } },
  };
}
