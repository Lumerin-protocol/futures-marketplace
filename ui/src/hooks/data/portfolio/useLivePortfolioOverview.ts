import { useMemo } from "react";
import { thresholdsFromShocks } from "../../../lib/marginRisk";
import type {
  Loadable,
  PortfolioAccount,
  PortfolioOverview,
  PortfolioPeriod,
  PortfolioRiskSummary,
  ScenarioRow,
} from "../../../lib/portfolio/model";
import { stressTest, summarizeRisk } from "../../../lib/portfolio/risk";
import { usePortfolioUnrealizedPnl } from "../pnl/usePortfolioUnrealizedPnl";
import { useFuturesSnapshot } from "../snapshot/futuresSnapshot";
import { usePerpsSnapshot } from "../snapshot/perpsSnapshot";
import { useGetFutureBalance } from "../useGetFutureBalance";
import { useGetMarketPrice } from "../useGetMarketPrice";
import { useLiquidationThresholds } from "../useLiquidationThresholds";
import { useMarginRisk } from "../useMarginRisk";
import { usePortfolioActivity } from "./usePortfolioActivity";
import { usePortfolioCoverage } from "./usePortfolioCoverage";
import { usePortfolioLegs } from "./usePortfolioLegs";
import { usePortfolioOrders } from "./usePortfolioOrders";
import { usePortfolioPnlWindow } from "./usePortfolioPnlWindow";
import { useUnsettledFunding } from "./useUnsettledFunding";

/**
 * The Overview from the chain and the indexers.
 *
 * Mostly a composition of what the trading page already reads, so the two pages
 * share cache entries and report the same figures. The only new reads are the
 * period's PnL window (which also carries its funding and closed positions), the
 * unsettled perps funding and the coverage dates; open orders and scenarios come
 * from data already loaded.
 */
export function useLivePortfolioOverview(
  address: `0x${string}` | undefined,
  period: PortfolioPeriod,
): PortfolioOverview {
  // Keeps the account slices (positions, orders, exposure, realized baselines)
  // current on the venues' 5s tick. Nothing here reads a market, so both run as
  // inactive venues and skip their books and trade feeds.
  useFuturesSnapshot({ address, isActiveVenue: false });
  usePerpsSnapshot({ address, isActiveVenue: false });

  const thresholds = useLiquidationThresholds(address);
  const marginRisk = useMarginRisk(address, thresholds.liqPrice);
  const unrealized = usePortfolioUnrealizedPnl(address);
  const balance = useGetFutureBalance(address);
  const unsettledFunding = useUnsettledFunding(address);
  const { data: index } = useGetMarketPrice();

  const legs = usePortfolioLegs(address);
  const { pnl, funding, closed } = usePortfolioPnlWindow(address, period);
  const activity = usePortfolioActivity(address);
  const coverage = usePortfolioCoverage();
  const orders = usePortfolioOrders(address, { snapshot: thresholds.snapshot, params: thresholds.params, index });

  const collateral = balance.data as bigint | undefined;
  const accountDebt = thresholds.snapshot?.accountDebt;

  const account = useMemo<Loadable<PortfolioAccount>>(
    () => ({
      data: {
        collateral: collateral ?? null,
        equity: marginRisk.equity,
        available: marginRisk.available,
        initialMargin: marginRisk.im,
        marginUsed: marginRisk.marginUsed,
        maintenanceMargin: marginRisk.mm,
        // A failed margin read must not leave a healthy-looking ratio on screen.
        ratioPercent: marginRisk.isError ? null : marginRisk.ratioPercent,
        tier: marginRisk.tier,
        belowIM: marginRisk.belowIM,
        accountDebt: accountDebt ?? null,
        unrealizedPnl: unrealized.total,
        unrealizedPerVenue: unrealized.perVenue,
        unsettledFunding,
      },
      isLoading: marginRisk.isLoading || unrealized.isLoading,
      isRefreshing: marginRisk.isRefreshing || unrealized.isRefreshing,
      isError: marginRisk.isError,
    }),
    [collateral, marginRisk, accountDebt, unrealized, unsettledFunding],
  );

  const legsData = legs.data;
  const risk = useMemo<Loadable<PortfolioRiskSummary>>(() => {
    if (!legsData || index === undefined || index === 0n) {
      return { data: null, isLoading: legs.isLoading, isRefreshing: false, isError: legs.isError };
    }
    const liquidation =
      thresholds.liqPrice !== undefined && thresholds.liqDirection !== undefined
        ? { price: thresholds.liqPrice, direction: thresholds.liqDirection }
        : undefined;
    return {
      data: summarizeRisk({
        legs: legsData,
        equity: marginRisk.equity,
        index,
        liquidation,
        alreadyUnderwater: thresholds.alreadyUnderwater,
        snapshot: thresholds.snapshot,
        params: thresholds.params,
      }),
      isLoading: false,
      isRefreshing: legs.isRefreshing,
      isError: false,
    };
  }, [
    legsData,
    legs.isLoading,
    legs.isRefreshing,
    legs.isError,
    index,
    marginRisk.equity,
    thresholds.liqPrice,
    thresholds.liqDirection,
    thresholds.alreadyUnderwater,
    thresholds.snapshot,
    thresholds.params,
  ]);

  const { snapshot: marginSnapshot, params: marginParams } = thresholds;
  const marginLoading = thresholds.isLoading;
  const marginError = thresholds.isError;
  const scenarios = useMemo<Loadable<ScenarioRow[]>>(() => {
    if (!marginSnapshot || !marginParams || index === undefined || index === 0n) {
      return { data: null, isLoading: marginLoading, isRefreshing: false, isError: marginError };
    }
    // The same shocks the account strip's margin ratio is computed with.
    const shocks = { imSpotShock: marginParams.imSpotShock, mmSpotShock: marginParams.mmSpotShock };
    return {
      data: stressTest(marginSnapshot, marginParams, index, shocks, thresholdsFromShocks(shocks)),
      isLoading: false,
      isRefreshing: false,
      isError: false,
    };
  }, [marginSnapshot, marginParams, marginLoading, marginError, index]);

  return { account, legs, risk, pnl, activity, funding, closed, orders, scenarios, coverage };
}
