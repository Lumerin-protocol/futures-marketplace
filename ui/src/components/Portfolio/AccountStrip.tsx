import { css, styled } from "next-yak";
import type { ReactNode } from "react";
import { formatMarginRatio, marginStatusCopy, RESTRICTED_STATUS_COPY } from "../../lib/marginRisk";
import { formatSignedUsdc, formatSignedUsdcFine, formatUsdc, pnlColor } from "../../lib/portfolio/format";
import { PORTFOLIO_HINTS } from "../../lib/portfolio/hints";
import type {
  Loadable,
  PortfolioAccount,
  PortfolioPeriod,
  PortfolioPnlWindow,
  PortfolioVenue,
} from "../../lib/portfolio/model";
import { PERIOD_LABELS } from "../../lib/portfolio/periods";
import { tokens } from "../../styles/tokens";
import { Metric } from "./Metric";
import { CardSurface } from "./PortfolioCard";
import { TIER_LABELS, tierColor } from "./tier";

const VENUE_LABELS: Record<PortfolioVenue, string> = { futures: "Futures", perpetual: "Perps" };

/** 0.01 USDC in payment-token units. */
const CENT = 10_000n;

const venueSplit = (perVenue: Partial<Record<PortfolioVenue, bigint>>): string | undefined => {
  const parts = (Object.keys(VENUE_LABELS) as PortfolioVenue[]).flatMap((venue) => {
    const value = perVenue[venue];
    return value === undefined ? [] : [`${VENUE_LABELS[venue]} ${formatSignedUsdc(value)}`];
  });
  return parts.length > 0 ? parts.join(" · ") : undefined;
};

const usdcOrNull = (value: bigint | null | undefined): string | null =>
  value === null || value === undefined ? null : formatUsdc(value);

interface AccountStripProps {
  account: Loadable<PortfolioAccount>;
  pnl: Loadable<PortfolioPnlWindow>;
  period: PortfolioPeriod;
  /** Quoted by the Danger status line. */
  liquidationPrice?: bigint;
  /** Deposit / Withdraw / Transfer, when the page can offer them. */
  actions?: ReactNode;
}

/** The whole account in one row: what it is worth, what it made, how much margin it has left. */
export const AccountStrip = ({ account, pnl, period, liquidationPrice, actions }: AccountStripProps) => {
  const figures = account.data;
  const loading = account.isLoading;
  const refreshing = account.isRefreshing;
  const realized = pnl.data?.total;
  const hasRatio = !account.isError && figures !== null && figures.ratioPercent !== null;
  const statusCopy =
    figures && hasRatio
      ? marginStatusCopy(figures.tier, { ratioPercent: figures.ratioPercent, liqPrice: liquidationPrice })
      : null;

  return (
    <CardSurface aria-label="Account">
      <StripHeader>
        <StripTitle>Account · USDC</StripTitle>
        {actions}
      </StripHeader>

      <Metrics>
        <Metric
          size="lg"
          label="Equity"
          hint={PORTFOLIO_HINTS.equity}
          value={usdcOrNull(figures?.equity)}
          isLoading={loading}
          isRefreshing={refreshing}
        />
        <Metric
          label="Collateral"
          hint={PORTFOLIO_HINTS.collateral}
          value={usdcOrNull(figures?.collateral)}
          isLoading={loading}
          isRefreshing={refreshing}
        />
        <Metric
          label="Unrealized PnL"
          hint={PORTFOLIO_HINTS.unrealized}
          value={figures?.unrealizedPnl != null ? formatSignedUsdc(figures.unrealizedPnl) : null}
          color={pnlColor(figures?.unrealizedPnl ?? null)}
          sub={figures ? venueSplit(figures.unrealizedPerVenue) : undefined}
          isLoading={loading}
          isRefreshing={refreshing}
        />
        <Metric
          label={`Realized PnL · ${PERIOD_LABELS[period]}`}
          hint={PORTFOLIO_HINTS.realized}
          value={realized ? formatSignedUsdc(realized.net) : null}
          color={pnlColor(realized?.net ?? null)}
          sub={
            realized
              ? `Incl. fees ${formatSignedUsdcFine(-realized.fees)} · funding ${formatSignedUsdcFine(realized.funding)}`
              : undefined
          }
          isLoading={pnl.isLoading}
          isRefreshing={pnl.isRefreshing}
        />
        <Metric
          label="Available"
          hint={PORTFOLIO_HINTS.available}
          value={usdcOrNull(figures?.available)}
          color={figures?.available === 0n ? tokens.text.muted : undefined}
          isLoading={loading}
          isRefreshing={refreshing}
        />
        <Metric
          label="Margin used"
          hint={PORTFOLIO_HINTS.marginUsed}
          value={usdcOrNull(figures?.marginUsed)}
          isLoading={loading}
          isRefreshing={refreshing}
        />
        <Metric
          label="Margin ratio"
          hint={PORTFOLIO_HINTS.marginRatio}
          value={figures && hasRatio ? formatMarginRatio(figures.ratioPercent) : null}
          color={figures && hasRatio ? tierColor(figures.tier) : undefined}
          sub={figures && hasRatio ? TIER_LABELS[figures.tier] : undefined}
          isLoading={loading}
          isRefreshing={refreshing}
        />
      </Metrics>

      {figures?.accountDebt != null && figures.accountDebt > 0n && (
        <WarningNote>
          Account debt {formatUsdc(figures.accountDebt)} USDC. {PORTFOLIO_HINTS.accountDebt}
        </WarningNote>
      )}
      {/* Dust is left to the funding card, which shows the exact amount accruing. */}
      {figures?.unsettledFunding != null && (figures.unsettledFunding >= CENT || figures.unsettledFunding <= -CENT) && (
        <InfoLine>
          Unsettled Perpetuals funding{" "}
          <strong style={{ color: pnlColor(figures.unsettledFunding) }}>
            {formatSignedUsdcFine(figures.unsettledFunding)}
          </strong>{" "}
          USDC. It reaches the balance with the next trade on that position.
        </InfoLine>
      )}
      {/* One status at a time, in the account panel's order: liquidation risk, then what the account can no longer do, then the plain caution line. */}
      {figures && statusCopy && (figures.tier === "danger" || figures.tier === "liquidatable") ? (
        <DangerNote>{statusCopy}</DangerNote>
      ) : figures?.belowIM && hasRatio ? (
        <WarningNote>{RESTRICTED_STATUS_COPY}</WarningNote>
      ) : figures && statusCopy && figures.tier === "caution" ? (
        <InfoLine style={{ color: tokens.trading.highlight }}>{statusCopy}</InfoLine>
      ) : null}
    </CardSurface>
  );
};

const StripHeader = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem;
`;

const StripTitle = styled.h2`
  margin: 0;
  font-size: 0.7rem;
  font-weight: 500;
  color: ${tokens.text.secondary};
  text-transform: uppercase;
  letter-spacing: 0.04em;
`;

const Metrics = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 1rem 1.25rem;
  align-items: start;
`;

const noteStyle = css`
  padding: 0.4rem 0.6rem;
  border-radius: 6px;
  font-size: 0.75rem;
  line-height: 1.4;
`;

const WarningNote = styled.div`
  ${noteStyle};
  color: ${tokens.trading.warning};
  background-color: ${tokens.perps.highlightBg};
  border: 1px solid ${tokens.perps.highlightBorderSoft};
`;

const DangerNote = styled.div`
  ${noteStyle};
  font-weight: 600;
  color: ${tokens.trading.short};
  background-color: ${tokens.trading.shortRowBgAlt};
  border: 1px solid ${tokens.trading.short};
`;

const InfoLine = styled.div`
  font-size: 0.75rem;
  line-height: 1.4;
  color: ${tokens.text.secondary};

  strong {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
`;
