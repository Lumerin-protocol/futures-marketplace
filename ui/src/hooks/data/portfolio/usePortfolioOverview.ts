import type { PortfolioOverview, PortfolioPeriod } from "../../../lib/portfolio/model";
import { useMockPortfolioOverview } from "./mock/useMockPortfolioOverview";
import { useLivePortfolioOverview } from "./useLivePortfolioOverview";

/**
 * Serves the page from bundled fixtures instead of the chain and indexers
 * (`REACT_APP_PORTFOLIO_MOCK`). Inlined at build time, so the choice is fixed per
 * build and the hook order never changes. Removing mock mode: delete `./mock`,
 * this constant and its uses, and point `usePortfolioOverview` at the live hook.
 */
export const IS_PORTFOLIO_MOCK = process.env.REACT_APP_PORTFOLIO_MOCK === true;

export const usePortfolioOverview: (
  address: `0x${string}` | undefined,
  period: PortfolioPeriod,
) => PortfolioOverview = IS_PORTFOLIO_MOCK ? useMockPortfolioOverview : useLivePortfolioOverview;
