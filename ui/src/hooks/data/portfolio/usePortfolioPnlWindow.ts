import { type UseQueryResult, useQueries } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { toClosedPosition } from "../../../lib/portfolio/closed";
import type {
  ClosedPosition,
  FundingEvent,
  Loadable,
  PortfolioPeriod,
  PortfolioPnlWindow,
  PortfolioVenue,
} from "../../../lib/portfolio/model";
import { hourBucketMs, sampleTimes } from "../../../lib/portfolio/periods";
import { buildPnlWindow, type TimedAmount, type VenuePnlInputs } from "../../../lib/portfolio/pnlWindow";
import { QUANTITY_SCALE } from "../../../lib/units";
import { graphqlRequest } from "../graphql";
import { PNL_VENUES, type ConfiguredPnlVenue } from "../pnl/venues";
import {
  PORTFOLIO_FIRST_CURSOR,
  PORTFOLIO_FIRST_SESSION_CURSOR,
  PORTFOLIO_PAGE_SIZE,
  PortfolioFeesQuery,
  PortfolioFundingQuery,
  PortfolioFuturesClosedQuery,
  PortfolioPerpsClosedQuery,
  portfolioPnlWindowQuery,
} from "../queries/portfolio";
import { subgraphRetryOptions } from "../subgraphRetry";

export const PORTFOLIO_PNL_WINDOW_QK = "PortfolioPnlWindow";

interface FeeRow {
  id: string;
  timestamp: string;
  tradingFee: string;
  liquidationFee: string | null;
}

interface FundingRow {
  id: string;
  timestamp: string;
  amount: string;
  transactionHash: string;
}

interface SessionRow {
  id: string;
  entryPrice: string;
  closePrice: string;
  maxQuantity: string;
  liquidatedQuantity: string;
  realizedPnl: string;
  tradingFees: string;
  openedAt: string;
  lastTradeAt: string;
  openingTrade: { tradeQuantity: string }[];
  liquidationTrades: { liquidationFee: string | null }[];
  /** Futures only. */
  expirationAt?: string;
  /** Perps only. */
  fundingFees?: string;
}

interface WindowResponse {
  me: { realizedPnl: string } | null;
  pnlFees: FeeRow[];
  pnlFunding?: FundingRow[];
  futuresClosed?: SessionRow[];
  perpsClosed?: SessionRow[];
  [sample: `pnlSample${number}`]: { cumulativeRealizedPnl: string }[];
}

/**
 * One venue's reads for a period: its PnL inputs, the positions it closed and, on
 * perps, the settlements behind the funding figure.
 */
interface VenueWindow {
  inputs: VenuePnlInputs;
  funding: FundingEvent[];
  closed: ClosedPosition[];
}

export interface PortfolioPeriodReads {
  pnl: Loadable<PortfolioPnlWindow>;
  funding: Loadable<FundingEvent[]>;
  closed: Loadable<ClosedPosition[]>;
}

/**
 * The rows after a full first page, by id. Paid only by an account with more than
 * a page of fee-bearing trades (or settlements) in the period, one request a page.
 */
async function remainingPages<T extends { id: string }>(
  firstPage: T[],
  fetchPage: (afterId: string) => Promise<T[]>,
): Promise<T[]> {
  const rows = [...firstPage];
  let page = firstPage;
  while (page.length === PORTFOLIO_PAGE_SIZE) {
    page = await fetchPage(page[page.length - 1].id);
    rows.push(...page);
  }
  return rows;
}

const toFee = (row: FeeRow): TimedAmount => ({
  timestamp: Number(row.timestamp),
  amount: BigInt(row.tradingFee) + (row.liquidationFee != null ? BigInt(row.liquidationFee) : 0n),
});

const toFundingEvent = (row: FundingRow): FundingEvent => ({
  id: row.id,
  time: Number(row.timestamp),
  amount: BigInt(row.amount),
  txHash: row.transactionHash,
});

const toClosed = (venue: PortfolioVenue, row: SessionRow): ClosedPosition =>
  toClosedPosition({
    id: row.id,
    venue,
    expirationAt: row.expirationAt != null ? BigInt(row.expirationAt) : undefined,
    entryPrice: BigInt(row.entryPrice),
    closePrice: BigInt(row.closePrice),
    maxQuantity: BigInt(row.maxQuantity),
    liquidatedQuantity: BigInt(row.liquidatedQuantity),
    realizedPnl: BigInt(row.realizedPnl),
    tradingFees: BigInt(row.tradingFees),
    liquidationFees: row.liquidationTrades.reduce(
      (sum, trade) => sum + (trade.liquidationFee != null ? BigInt(trade.liquidationFee) : 0n),
      0n,
    ),
    fundingFees: row.fundingFees != null ? BigInt(row.fundingFees) : undefined,
    openedAt: Number(row.openedAt),
    lastTradeAt: Number(row.lastTradeAt),
    openingQuantity: row.openingTrade[0] ? BigInt(row.openingTrade[0].tradeQuantity) : null,
    quantityScale: venue === "perpetual" ? QUANTITY_SCALE : 1n,
  });

async function fetchVenueWindow(
  venue: ConfiguredPnlVenue,
  address: string,
  times: readonly number[],
): Promise<VenueWindow> {
  const isPerps = venue.id === "perpetual";
  const since = String(times[0]);
  const variables: Record<string, unknown> = {
    address,
    since,
    pageSize: PORTFOLIO_PAGE_SIZE,
    feesAfterId: PORTFOLIO_FIRST_CURSOR,
    sessionsAfterId: PORTFOLIO_FIRST_SESSION_CURSOR,
  };
  if (isPerps) variables.fundingAfterId = PORTFOLIO_FIRST_CURSOR;
  times.forEach((time, index) => {
    variables[`sampleAt${index}`] = String(time);
  });

  const response = await graphqlRequest<WindowResponse>(
    portfolioPnlWindowQuery(venue.id, times.length),
    variables,
    venue.subgraphUrl,
  );

  const fees = await remainingPages(response.pnlFees, (feesAfterId) =>
    graphqlRequest<{ pnlFees: FeeRow[] }>(
      PortfolioFeesQuery,
      { address, since, pageSize: PORTFOLIO_PAGE_SIZE, feesAfterId },
      venue.subgraphUrl,
    ).then((page) => page.pnlFees),
  );
  const fundingRows = isPerps
    ? await remainingPages(response.pnlFunding ?? [], (fundingAfterId) =>
        graphqlRequest<{ pnlFunding: FundingRow[] }>(
          PortfolioFundingQuery,
          { address, since, pageSize: PORTFOLIO_PAGE_SIZE, fundingAfterId },
          venue.subgraphUrl,
        ).then((page) => page.pnlFunding),
      )
    : [];
  const funding = fundingRows.map(toFundingEvent);
  const closedRows = await remainingPages(
    (isPerps ? response.perpsClosed : response.futuresClosed) ?? [],
    (sessionsAfterId) =>
      graphqlRequest<Pick<WindowResponse, "futuresClosed" | "perpsClosed">>(
        isPerps ? PortfolioPerpsClosedQuery : PortfolioFuturesClosedQuery,
        { address, since, pageSize: PORTFOLIO_PAGE_SIZE, sessionsAfterId },
        venue.subgraphUrl,
      ).then((page) => (isPerps ? page.perpsClosed : page.futuresClosed) ?? []),
  );

  return {
    inputs: {
      venue: venue.id,
      lifetimeRealized: response.me ? BigInt(response.me.realizedPnl) : null,
      samples: times.map((_, index) => {
        const row = response[`pnlSample${index}`]?.[0];
        return row ? BigInt(row.cumulativeRealizedPnl) : null;
      }),
      fees: fees.map(toFee),
      funding: funding.map((event) => ({ timestamp: event.time, amount: event.amount })),
    },
    funding,
    closed: closedRows.map((row) => toClosed(venue.id, row)),
  };
}

const PERPS_INDEX = PNL_VENUES.findIndex((venue) => venue.id === "perpetual");

/**
 * Realized PnL over `period` across both venues, net of fees and with perps
 * funding, plus the cumulative series the chart draws, every funding settlement
 * in the period (the read pages through them for the funding total, so listing
 * them costs nothing more) and the positions that closed in it.
 *
 * One request per venue however much the account has traded (see
 * `pnlSampleSlice`), fetched on demand and never on a tick. The sample times move
 * on the hour, so the cache entry holds for an hour unless a transaction drops it
 * (`invalidatePortfolioPnl`).
 */
export function usePortfolioPnlWindow(
  address: `0x${string}` | undefined,
  period: PortfolioPeriod,
): PortfolioPeriodReads {
  const nowMs = hourBucketMs();
  const times = useMemo(() => sampleTimes(period, nowMs), [period, nowMs]);

  const combine = useCallback(
    (results: UseQueryResult<VenueWindow>[]): PortfolioPeriodReads => {
      // A venue still on its first read holds the total back, so a half-summed
      // figure is never painted; a venue whose read failed is left out instead.
      const anyLoading = results.some((result) => result.isLoading);
      const inputs = results.flatMap((result) => (result.data ? [result.data.inputs] : []));
      const data =
        anyLoading || inputs.length === 0 ? null : buildPnlWindow(period, times, nowMs / 1000, inputs);
      const isFetching = results.some((result) => result.isFetching);
      const anyError = results.some((result) => result.isError);
      const perps = PERPS_INDEX === -1 ? undefined : results[PERPS_INDEX];
      const closed =
        anyLoading || inputs.length === 0 ? null : results.flatMap((result) => result.data?.closed ?? []);
      return {
        pnl: {
          data,
          isLoading: data === null && anyLoading,
          isRefreshing: data !== null && isFetching,
          isError: data === null && !anyLoading && anyError,
        },
        closed: {
          data: closed,
          isLoading: closed === null && anyLoading,
          isRefreshing: closed !== null && isFetching,
          isError: closed === null && !anyLoading && anyError,
        },
        funding: perps
          ? {
              data: perps.data?.funding ?? null,
              isLoading: perps.isLoading,
              isRefreshing: !!perps.data && perps.isFetching,
              isError: !perps.data && perps.isError,
            }
          : { data: [], isLoading: false, isRefreshing: false, isError: false },
      };
    },
    [period, times, nowMs],
  );

  return useQueries({
    queries: PNL_VENUES.map((venue) => ({
      queryKey: [PORTFOLIO_PNL_WINDOW_QK, venue.id, address, period, times[0], times.length],
      queryFn: () => {
        if (!address) throw new Error("usePortfolioPnlWindow: address is required");
        return fetchVenueWindow(venue, address.toLowerCase(), times);
      },
      enabled: !!address,
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      ...subgraphRetryOptions,
    })),
    combine,
  });
}
