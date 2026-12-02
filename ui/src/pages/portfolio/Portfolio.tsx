import { styled } from "next-yak";
import { useCallback } from "react";
import { useSearchParams } from "react-router";
import { useAccount } from "wagmi";
import { AccountActions } from "../../components/Portfolio/AccountActions";
import { AccountStrip } from "../../components/Portfolio/AccountStrip";
import { ClosedPositionsCard } from "../../components/Portfolio/ClosedPositionsCard";
import { CoverageNotice } from "../../components/Portfolio/CoverageNotice";
import { CumulativePnlCard } from "../../components/Portfolio/CumulativePnlCard";
import { ExposureCard } from "../../components/Portfolio/ExposureCard";
import { FundingCard } from "../../components/Portfolio/FundingCard";
import { OpenOrdersCard } from "../../components/Portfolio/OpenOrdersCard";
import { OpenPositionsCard } from "../../components/Portfolio/OpenPositionsCard";
import { RecentActivityCard } from "../../components/Portfolio/RecentActivityCard";
import { RiskSummaryCard } from "../../components/Portfolio/RiskSummaryCard";
import { SegmentedControl } from "../../components/SegmentedControl";
import { RiskToast } from "../../components/Widgets/Futures/RiskToast";
import { useIndexerOutageToast } from "../../hooks/data/indexerErrors";
import { IS_PORTFOLIO_MOCK, usePortfolioOverview } from "../../hooks/data/portfolio/usePortfolioOverview";
import type { PortfolioPeriod } from "../../lib/portfolio/model";
import {
  DEFAULT_PORTFOLIO_PERIOD,
  hourBucketMs,
  PERIOD_LABELS,
  PORTFOLIO_PERIODS,
  parsePortfolioPeriod,
  periodStart,
} from "../../lib/portfolio/periods";
import { tokens } from "../../styles/tokens";

const PERIOD_OPTIONS = PORTFOLIO_PERIODS.map((value) => ({ value, label: PERIOD_LABELS[value] }));

export const Portfolio = () => {
  const { address } = useAccount();
  const [searchParams, setSearchParams] = useSearchParams();
  const period = parsePortfolioPeriod(searchParams.get("range"));
  const indexerOutage = useIndexerOutageToast();
  const overview = usePortfolioOverview(address, period);

  const setPeriod = useCallback(
    (next: PortfolioPeriod) => {
      setSearchParams(
        (current) => {
          const params = new URLSearchParams(current);
          if (next === DEFAULT_PORTFOLIO_PERIOD) params.delete("range");
          else params.set("range", next);
          return params;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const hasAccount = IS_PORTFOLIO_MOCK || address !== undefined;
  const start = overview.pnl.data?.start ?? periodStart(period, hourBucketMs());

  return (
    <Page>
      <RiskToast items={indexerOutage.toasts} onDismiss={indexerOutage.dismiss} />

      {!hasAccount ? (
        <ConnectPrompt>Connect your wallet to see your portfolio.</ConnectPrompt>
      ) : (
        <>
          <Toolbar>
            {IS_PORTFOLIO_MOCK ? (
              <MockBadge title="Built with REACT_APP_PORTFOLIO_MOCK: every figure on this page is generated, not read from the chain.">
                Mock data
              </MockBadge>
            ) : (
              <span />
            )}
            <SegmentedControl label="Period" options={PERIOD_OPTIONS} value={period} onChange={setPeriod} />
          </Toolbar>

          <CoverageNotice coverage={overview.coverage} periodStart={start} />

          <AccountStrip
            account={overview.account}
            pnl={overview.pnl}
            period={period}
            liquidationPrice={overview.risk.data?.liquidationPrice ?? undefined}
            actions={
              !IS_PORTFOLIO_MOCK && address ? <AccountActions address={address} account={overview.account} /> : null
            }
          />

          <Grid>
            <Column>
              <CumulativePnlCard pnl={overview.pnl} period={period} />
              <OpenPositionsCard legs={overview.legs} />
            </Column>
            <Column>
              <RiskSummaryCard risk={overview.risk} scenarios={overview.scenarios} />
              <ExposureCard legs={overview.legs} risk={overview.risk} />
            </Column>
          </Grid>

          {/* Its own row: a busy book runs to dozens of orders, which would stretch the cards beside it. */}
          <OpenOrdersCard orders={overview.orders} />

          <ClosedPositionsCard key={`closed-${period}`} closed={overview.closed} period={period} />

          <RecentActivityCard activity={overview.activity} />

          <FundingCard
            key={period}
            funding={overview.funding}
            period={period}
            unsettled={overview.account.data?.unsettledFunding ?? null}
          />
        </>
      )}
    </Page>
  );
};

const Page = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem;
  width: 100%;
  margin-top: 10px;
  padding-bottom: 2rem;
`;

const Toolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem;
`;

const MockBadge = styled.span`
  padding: 0.2rem 0.55rem;
  border-radius: ${tokens.radius.sm};
  font-size: 0.7rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: ${tokens.trading.warning};
  background-color: ${tokens.perps.highlightBg};
  border: 1px solid ${tokens.perps.highlightBorderSoft};
  cursor: help;
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr);
  gap: 1rem;
  align-items: stretch;

  @media (max-width: 1024px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const Column = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;

  & > * {
    flex: 1 1 auto;
  }
`;

const ConnectPrompt = styled.div`
  padding: 3rem 1rem;
  text-align: center;
  font-size: 0.9rem;
  color: ${tokens.text.muted};
  background-color: ${tokens.card.bg};
  border: 1px solid ${tokens.border.default};
  border-radius: ${tokens.radius.md};
`;
