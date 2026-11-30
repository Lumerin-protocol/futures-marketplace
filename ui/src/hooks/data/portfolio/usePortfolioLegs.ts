import { type UseQueryResult, useQueries, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { type LegInput, toPortfolioLegs } from "../../../lib/portfolio/legs";
import type { Loadable, PortfolioLeg } from "../../../lib/portfolio/model";
import type { OpenPositionLeg } from "../pnl/exposure";
import { openExposureQuery } from "../pnl/usePortfolioUnrealizedPnl";
import { PNL_VENUES } from "../pnl/venues";
import { useGetMarketPrice } from "../useGetMarketPrice";
import { usePortfolioSnapshot } from "../usePortfolioSnapshot";

/**
 * Every open position, priced. Reads the same cache entries as the header's
 * unrealized PnL (`openExposureQuery`) and the same marks, so it costs no request
 * of its own and its rows add up to the header's figure.
 */
export function usePortfolioLegs(address: `0x${string}` | undefined): Loadable<PortfolioLeg[]> {
  const qc = useQueryClient();
  const { data: index } = useGetMarketPrice();
  const { snapshot, markRanges } = usePortfolioSnapshot(address);

  const combine = useCallback(
    (results: UseQueryResult<OpenPositionLeg[]>[]): Loadable<PortfolioLeg[]> => {
      const anyLoading = results.some((result) => result.isLoading);
      const isFetching = results.some((result) => result.isFetching);
      // A zero index is an unusable oracle read, not a worthless book.
      if (anyLoading || index === undefined || index === 0n) {
        return { data: null, isLoading: anyLoading || isFetching, isRefreshing: false, isError: false };
      }
      const input: { futures: LegInput[]; perps: LegInput[] } = { futures: [], perps: [] };
      let reported = 0;
      results.forEach((result, i) => {
        if (!result.data) return;
        reported += 1;
        input[PNL_VENUES[i]?.id === "perpetual" ? "perps" : "futures"].push(...result.data);
      });
      if (reported === 0) {
        return { data: null, isLoading: false, isRefreshing: false, isError: results.some((r) => r.isError) };
      }
      return {
        data: toPortfolioLegs(input, {
          index,
          perpsMark: snapshot?.perp.mark,
          markRanges,
          perpsPendingDrift: snapshot?.perp.pendingDrift,
        }),
        isLoading: false,
        isRefreshing: isFetching,
        isError: false,
      };
    },
    [index, snapshot, markRanges],
  );

  return useQueries({
    queries: PNL_VENUES.map((venue) => openExposureQuery(qc, venue, address)),
    combine,
  });
}
