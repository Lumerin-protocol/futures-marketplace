import { styled } from "next-yak";
import { formatSignedUsdc, formatSignedUsdcFine, pnlColor } from "../../lib/portfolio/format";
import { PORTFOLIO_HINTS } from "../../lib/portfolio/hints";
import type { Loadable, PortfolioPeriod, PortfolioPnlWindow } from "../../lib/portfolio/model";
import { PERIOD_LABELS } from "../../lib/portfolio/periods";
import { tokens } from "../../styles/tokens";
import { Skeleton } from "../Skeleton";
import { CumulativePnlChart } from "./CumulativePnlChart";
import { CardMessage, PortfolioCard } from "./PortfolioCard";

interface CumulativePnlCardProps {
  pnl: Loadable<PortfolioPnlWindow>;
  period: PortfolioPeriod;
}

export const CumulativePnlCard = ({ pnl, period }: CumulativePnlCardProps) => {
  const data = pnl.data;
  const hasActivity =
    data !== null && (data.total.realized !== 0n || data.total.fees !== 0n || data.total.funding !== 0n);

  let body = null;
  if (pnl.isLoading) {
    body = <Skeleton height={240} />;
  } else if (!data) {
    body = <CardMessage>{pnl.isError ? "Realized PnL is unavailable right now." : "Connect a wallet to see realized PnL."}</CardMessage>;
  } else if (!hasActivity) {
    body = <CardMessage>No realized PnL in this period.</CardMessage>;
  } else {
    body = (
      <>
        <CumulativePnlChart series={data.series} />
        {/* Each line adds up to the total on its own: by venue, then by source. */}
        <Breakdown>
          <span>
            {data.perVenue.futures && <span>Futures {formatSignedUsdc(data.perVenue.futures.net)}</span>}
            {data.perVenue.perpetual && <span>Perpetuals {formatSignedUsdc(data.perVenue.perpetual.net)}</span>}
          </span>
          <span>
            <span>Trading {formatSignedUsdc(data.total.realized)}</span>
            <span>Fees {formatSignedUsdcFine(-data.total.fees)}</span>
            <span>Funding {formatSignedUsdcFine(data.total.funding)}</span>
          </span>
        </Breakdown>
      </>
    );
  }

  return (
    <PortfolioCard
      title={`Cumulative realized PnL · ${PERIOD_LABELS[period]}`}
      hint={PORTFOLIO_HINTS.cumulativePnl}
      trailing={
        data ? <span style={{ color: pnlColor(data.total.net) }}>{formatSignedUsdc(data.total.net)} USDC</span> : null
      }
    >
      {body}
    </PortfolioCard>
  );
};

const Breakdown = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.25rem 1.5rem;
  font-size: 0.75rem;
  color: ${tokens.text.muted};
  font-variant-numeric: tabular-nums;

  & > span {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
  }
`;
