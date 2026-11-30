import { styled } from "next-yak";
import { formatHashrate, formatSignedPercent, formatSignedUsdc, formatUsdc } from "../../lib/portfolio/format";
import { PORTFOLIO_HINTS } from "../../lib/portfolio/hints";
import type { Loadable, PortfolioRiskSummary } from "../../lib/portfolio/model";
import { tokens } from "../../styles/tokens";
import { Metric } from "./Metric";
import { PortfolioCard } from "./PortfolioCard";

const abs = (value: bigint) => (value < 0n ? -value : value);

/** The liquidation cell: a level, none at any price, or already past it. */
function liquidationCell(risk: PortfolioRiskSummary) {
  if (risk.alreadyUnderwater) {
    return { value: "Now", color: tokens.trading.short, sub: "Below maintenance margin at the current index" };
  }
  if (risk.liquidationPrice === null) {
    return { value: "None", color: undefined, sub: "No liquidation level at any index price" };
  }
  const arrow = risk.liquidationDirection === "up" ? "↑" : "↓";
  const distance =
    risk.distanceToLiquidation === null ? "" : `${arrow} ${formatSignedPercent(risk.distanceToLiquidation)} `;
  return {
    value: formatUsdc(risk.liquidationPrice),
    color: tokens.trading.warning,
    sub: `${distance}from index ${formatUsdc(risk.index)}`,
  };
}

export const RiskSummaryCard = ({ risk }: { risk: Loadable<PortfolioRiskSummary> }) => {
  const data = risk.data;
  const liquidation = data ? liquidationCell(data) : null;
  const loading = risk.isLoading;

  return (
    <PortfolioCard title="Risk">
      <Grid>
        <Metric
          label="Liquidation price"
          hint={PORTFOLIO_HINTS.liquidationPrice}
          value={liquidation?.value ?? null}
          color={liquidation?.color}
          sub={liquidation?.sub}
          isLoading={loading}
        />
        <Metric
          label="PnL per 1% move"
          hint={PORTFOLIO_HINTS.pnlPerPercent}
          value={data?.pnlPerPercent != null ? `±${formatUsdc(abs(data.pnlPerPercent))}` : null}
          sub="For a 1% hashprice index move"
          isLoading={loading}
        />
        <Metric
          label="Net exposure"
          hint={PORTFOLIO_HINTS.netExposure}
          value={data ? formatSignedUsdc(data.exposure.net) : null}
          sub={data ? formatHashrate(data.exposure.netHashrate, true) : undefined}
          isLoading={loading}
        />
        <Metric
          label="Leverage"
          hint={PORTFOLIO_HINTS.leverage}
          value={data?.leverage != null ? `${data.leverage.toFixed(2)}×` : null}
          sub={data ? `Gross ${formatUsdc(data.exposure.gross)} USDC` : undefined}
          isLoading={loading}
        />
      </Grid>
      <Footnote>Margin is shared by Futures and Perpetuals, so the account has one liquidation level.</Footnote>
    </PortfolioCard>
  );
};

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1.1rem 1.25rem;
`;

const Footnote = styled.p`
  margin: auto 0 0;
  font-size: 0.7rem;
  line-height: 1.4;
  color: ${tokens.text.muted};
`;
