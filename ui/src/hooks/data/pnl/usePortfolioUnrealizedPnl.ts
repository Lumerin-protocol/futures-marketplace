import { type QueryClient, useQueries, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import type { MarkRange } from "@hashpower/portfolio-margin";
import { legMarkPrice, sumUnrealizedPnl, type UnrealizedLeg } from "../../../lib/portfolioPnl";
import { snapshotFedQueryOptions } from "../snapshot/config";
import { readViaSnapshot } from "../snapshot/snapshotFed";
import { useGetMarketPrice } from "../useGetMarketPrice";
import { usePortfolioSnapshot } from "../usePortfolioSnapshot";
import { aggregateVenuePnl, type VenuePnlAggregate } from "./aggregate";
import type { OpenPositionLeg } from "./exposure";
import { PNL_VENUES, type ConfiguredPnlVenue } from "./venues";

export const PORTFOLIO_OPEN_EXPOSURE_QK = "PortfolioOpenExposure";

/**
 * The query for one venue's open exposure, fed by that venue's snapshot tick.
 *
 * Shared by every reader of the open legs so they resolve to one cache entry per
 * venue rather than each fetching the same rows.
 */
export const openExposureQuery = (
  qc: QueryClient,
  venue: ConfiguredPnlVenue,
  address: `0x${string}` | undefined,
) => ({
  queryKey: [PORTFOLIO_OPEN_EXPOSURE_QK, venue.id, address],
  queryFn: () => {
    if (!address) throw new Error("openExposureQuery: address is required");
    return readViaSnapshot(qc, venue.id, [PORTFOLIO_OPEN_EXPOSURE_QK, venue.id, address], () =>
      venue.fetchOpenExposure({
        address,
        subgraphUrl: venue.subgraphUrl,
        quantityScale: venue.quantityScale,
      }),
    );
  },
  enabled: !!address,
  ...snapshotFedQueryOptions,
});

/** Each leg at the mark its venue values it at (see `legMarkPrice`). */
const priceLegs = (
  legs: OpenPositionLeg[],
  isPerps: boolean,
  index: bigint,
  perpsMark: bigint | undefined,
  markRanges: ReadonlyMap<bigint, MarkRange> | undefined,
): UnrealizedLeg[] =>
  legs.map((leg) => ({
    netQuantity: leg.netQuantity,
    entryPrice: leg.entryPrice,
    markPrice: legMarkPrice(leg, isPerps, index, perpsMark, markRanges),
    quantityScale: leg.quantityScale,
  }));

/**
 * The account's unrealized PnL on open positions, summed across venues.
 *
 * Exposure and price are read separately: the subgraph reads refresh on the slow
 * background interval while the mark polls every 10s, and pricing happens here
 * so a price tick re-values the book without re-fetching it.
 */
export function usePortfolioUnrealizedPnl(
  address: `0x${string}` | undefined,
): VenuePnlAggregate {
  const { data: markPrice } = useGetMarketPrice();
  const { snapshot, markRanges } = usePortfolioSnapshot(address);
  const qc = useQueryClient();

  const results = useQueries({
    queries: PNL_VENUES.map((venue) => openExposureQuery(qc, venue, address)),
  });

  const venueIds = useMemo(() => PNL_VENUES.map((venue) => venue.id), []);

  // A zero mark means the oracle read came back unusable, not that the book is
  // worth nothing; pricing against it would post a loss the size of the whole
  // position. Treat it as no mark at all and report nothing.
  const hasMark = markPrice !== undefined && markPrice > 0n;

  const perpsMark = snapshot?.perp.mark;
  // The glide's drift not yet folded into the perps entry is part of that position's PnL.
  const pendingDrift = snapshot?.perp.pendingDrift ?? 0n;

  const priced = results.map((result, i) => {
    const isPerps = PNL_VENUES[i]?.id === "perpetual";
    return {
      // Without a mark there is no PnL to state, so the venue reads as unreported
      // rather than as zero.
      data:
        hasMark && result.data !== undefined
          ? sumUnrealizedPnl(priceLegs(result.data, isPerps, markPrice, perpsMark, markRanges)) +
            (isPerps ? pendingDrift : 0n)
          : undefined,
      isError: result.isError,
      isFetching: result.isFetching,
    };
  });

  return aggregateVenuePnl(priced, venueIds);
}
