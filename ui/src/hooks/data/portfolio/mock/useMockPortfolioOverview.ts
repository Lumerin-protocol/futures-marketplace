import { useMemo } from "react";
import type { PortfolioOverview, PortfolioPeriod } from "../../../../lib/portfolio/model";
import { hourBucketMs } from "../../../../lib/portfolio/periods";
import { buildMockOverview } from "./mockOverview";

/** Same signature as the live hook; the address is ignored, the fixture is one account. */
export function useMockPortfolioOverview(
  _address: `0x${string}` | undefined,
  period: PortfolioPeriod,
): PortfolioOverview {
  const nowMs = hourBucketMs();
  return useMemo(() => buildMockOverview(period, nowMs), [period, nowMs]);
}
