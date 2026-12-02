import { commonSlices } from "./common";
import { buildDocument, defineSlices, type Slice } from "./slice";

/**
 * What the portfolio page asks the venue subgraphs for, beyond the account slices
 * the venue ticks already carry.
 *
 * Kept out of `futuresSlices` / `perpsSlices` on purpose: the snapshot drivers
 * assemble their documents from those two sets only, so nothing here can ever
 * ride the 5-second tick. Every document is fetched on demand and cached.
 */

/** The most graph-node returns in one page. */
export const PORTFOLIO_PAGE_SIZE = 1000;

/** First `id_gt` cursor: every id sorts after the empty byte string. */
export const PORTFOLIO_FIRST_CURSOR = "0x";

/** The same for `PositionSession`, whose ids are strings. */
export const PORTFOLIO_FIRST_SESSION_CURSOR = "";

/**
 * A closed position on either venue. The session's first trade gives its side
 * (the indexer stores none), and liquidation fees come from its trades because
 * the session's own fee total leaves them out.
 */
const CLOSED_SESSION_FIELDS = `
      id
      entryPrice
      closePrice
      maxQuantity
      liquidatedQuantity
      realizedPnl
      tradingFees
      openedAt
      lastTradeAt
      openingTrade: trades(first: 1, orderBy: timestamp, orderDirection: asc) {
        tradeQuantity
      }
      liquidationTrades: trades(where: { liquidationFee_gt: "0" }) {
        liquidationFee
      }`;

export const portfolioSlices = defineSlices({
  /**
   * Fees paid since the period start, with when they were paid, so the cumulative
   * chart can book each one on its day. Same filter as `feesInWindow`: maker fills
   * are free at current rates and fall outside it.
   */
  pnlFees: {
    alias: "pnlFees",
    group: "history",
    cacheKey: `["PortfolioPnlWindow", venue, address, period, …]`,
    vars: { address: "ID!", since: "BigInt!", pageSize: "Int!", feesAfterId: "Bytes!" },
    field: `
    pnlFees: trades(
      where: {
        or: [
          { user: $address, timestamp_gte: $since, tradingFee_not: "0", id_gt: $feesAfterId }
          { user: $address, timestamp_gte: $since, liquidationFee_gt: "0", id_gt: $feesAfterId }
        ]
      }
      orderBy: id
      orderDirection: asc
      first: $pageSize
    ) {
      id
      timestamp
      tradingFee
      liquidationFee
    }`,
  },

  /**
   * Perps funding settled since the period start, one row per settlement: the
   * period's funding total and the funding table both read it. Positive `amount` =
   * received.
   */
  pnlFunding: {
    alias: "pnlFunding",
    group: "history",
    cacheKey: `["PortfolioPnlWindow", "perpetual", address, period, …]`,
    vars: { address: "ID!", since: "BigInt!", pageSize: "Int!", fundingAfterId: "Bytes!" },
    field: `
    pnlFunding: fundingSettlements(
      where: { user: $address, timestamp_gte: $since, id_gt: $fundingAfterId }
      orderBy: id
      orderDirection: asc
      first: $pageSize
    ) {
      id
      timestamp
      amount
      transactionHash
    }`,
  },

  /** Futures positions that closed since the period start, settlements at expiry included. */
  futuresClosed: {
    alias: "futuresClosed",
    group: "history",
    cacheKey: `["PortfolioPnlWindow", "futures", address, period, …]`,
    vars: { address: "ID!", since: "BigInt!", pageSize: "Int!", sessionsAfterId: "String!" },
    field: `
    futuresClosed: positionSessions(
      where: { user: $address, status: CLOSE, lastTradeAt_gte: $since, id_gt: $sessionsAfterId }
      orderBy: id
      orderDirection: asc
      first: $pageSize
    ) {${CLOSED_SESSION_FIELDS}
      expirationAt
    }`,
  },

  /** Perps positions that closed since the period start, with the funding each settled. */
  perpsClosed: {
    alias: "perpsClosed",
    group: "history",
    cacheKey: `["PortfolioPnlWindow", "perpetual", address, period, …]`,
    vars: { address: "ID!", since: "BigInt!", pageSize: "Int!", sessionsAfterId: "String!" },
    field: `
    perpsClosed: positionSessions(
      where: { user: $address, status: CLOSE, lastTradeAt_gte: $since, id_gt: $sessionsAfterId }
      orderBy: id
      orderDirection: asc
      first: $pageSize
    ) {${CLOSED_SESSION_FIELDS}
      fundingFees
    }`,
  },

  /** The block the futures indexer starts at: nothing before it is in any history. */
  futuresCoverage: {
    alias: "futuresCoverage",
    group: "constants",
    cacheKey: `["PortfolioCoverage", "futures"]`,
    vars: {},
    field: `
    futuresCoverage: futures(id: "0") {
      startBlock
    }`,
  },

  /** The same for the perps indexer. */
  perpsCoverage: {
    alias: "perpsCoverage",
    group: "constants",
    cacheKey: `["PortfolioCoverage", "perpetual"]`,
    vars: {},
    field: `
    perpsCoverage: perps_collection {
      startBlock
    }`,
  },
}) satisfies Record<string, Slice>;

/**
 * The account's lifetime realized PnL as it stood at sample time `index`: the
 * running total carried by the newest trade before it. One row however much the
 * account has traded, which is what keeps the cumulative chart affordable.
 */
export const pnlSampleSlice = (index: number): Slice => ({
  alias: `pnlSample${index}`,
  group: "history",
  cacheKey: `["PortfolioPnlWindow", venue, address, period, …]`,
  vars: { address: "ID!", [`sampleAt${index}`]: "BigInt!" },
  field: `
    pnlSample${index}: trades(
      where: { user: $address, timestamp_lt: $sampleAt${index} }
      orderBy: timestamp
      orderDirection: desc
      first: 1
    ) {
      cumulativeRealizedPnl
    }`,
});

/**
 * Everything one venue needs for a period, in one request: the lifetime total,
 * one sample per chart point, and the first page of fees, of closed positions
 * and, on perps, of funding.
 */
export const portfolioPnlWindowQuery = (venue: "futures" | "perpetual", sampleCount: number): string =>
  buildDocument(`PortfolioPnlWindow_${venue}_${sampleCount}`, [
    commonSlices.me,
    ...Array.from({ length: sampleCount }, (_, index) => pnlSampleSlice(index)),
    portfolioSlices.pnlFees,
    ...(venue === "perpetual"
      ? [portfolioSlices.pnlFunding, portfolioSlices.perpsClosed]
      : [portfolioSlices.futuresClosed]),
  ]);

/** Fees past their first page. Valid on either venue's subgraph. */
export const PortfolioFeesQuery = buildDocument("PortfolioFees", [portfolioSlices.pnlFees]);

/** Funding past its first page. Perps only. */
export const PortfolioFundingQuery = buildDocument("PortfolioFunding", [portfolioSlices.pnlFunding]);

/** Closed positions past their first page, one document per venue. */
export const PortfolioFuturesClosedQuery = buildDocument("PortfolioFuturesClosed", [portfolioSlices.futuresClosed]);

export const PortfolioPerpsClosedQuery = buildDocument("PortfolioPerpsClosed", [portfolioSlices.perpsClosed]);

export const FuturesCoverageQuery = buildDocument("FuturesCoverage", [portfolioSlices.futuresCoverage]);

export const PerpsCoverageQuery = buildDocument("PerpsCoverage", [portfolioSlices.perpsCoverage]);
