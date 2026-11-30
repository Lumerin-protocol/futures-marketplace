import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useBlock } from "wagmi";
import type { PortfolioCoverage } from "../../../lib/portfolio/model";
import { graphqlRequest } from "../graphql";
import { FuturesCoverageQuery, PerpsCoverageQuery } from "../queries/portfolio";
import { subgraphRetryOptions } from "../subgraphRetry";

const PORTFOLIO_COVERAGE_QK = "PortfolioCoverage";

const PERPS_SUBGRAPH_URL = process.env.REACT_APP_SUBGRAPH_PERPS_URL;

/** Fixed for the life of a deployment: read once, kept until reload. */
const forever = { staleTime: Number.POSITIVE_INFINITY, gcTime: Number.POSITIVE_INFINITY } as const;

/**
 * When each venue's indexed history begins: the timestamp of the indexer's start
 * block. Nothing before it is in any realized figure, chart or list, and the start
 * block moves when an upgrade re-bases the indexer, so the page states it.
 */
export function usePortfolioCoverage(): PortfolioCoverage | null {
  const futuresStart = useQuery({
    queryKey: [PORTFOLIO_COVERAGE_QK, "futures"],
    queryFn: () =>
      graphqlRequest<{ futuresCoverage: { startBlock: string } | null }>(FuturesCoverageQuery).then(
        (response) => response.futuresCoverage?.startBlock ?? null,
      ),
    ...subgraphRetryOptions,
    ...forever,
  });

  const perpsStart = useQuery({
    queryKey: [PORTFOLIO_COVERAGE_QK, "perpetual"],
    queryFn: () =>
      graphqlRequest<{ perpsCoverage: { startBlock: string }[] }>(PerpsCoverageQuery, {}, PERPS_SUBGRAPH_URL).then(
        (response) => response.perpsCoverage[0]?.startBlock ?? null,
      ),
    enabled: !!PERPS_SUBGRAPH_URL,
    ...subgraphRetryOptions,
    ...forever,
  });

  const futuresBlock = useBlock({
    blockNumber: futuresStart.data ? BigInt(futuresStart.data) : undefined,
    query: { enabled: !!futuresStart.data, ...forever },
  });
  const perpsBlock = useBlock({
    blockNumber: perpsStart.data ? BigInt(perpsStart.data) : undefined,
    query: { enabled: !!perpsStart.data, ...forever },
  });

  return useMemo(() => {
    const since: PortfolioCoverage["since"] = {};
    if (futuresBlock.data) since.futures = Number(futuresBlock.data.timestamp);
    if (perpsBlock.data) since.perpetual = Number(perpsBlock.data.timestamp);
    return Object.keys(since).length > 0 ? { since } : null;
  }, [futuresBlock.data, perpsBlock.data]);
}
