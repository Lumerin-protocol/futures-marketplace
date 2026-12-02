import { styled } from "next-yak";
import { useMemo, useState } from "react";
import { formatInstrumentSuffix } from "../../lib/instruments";
import { summarizePerformance } from "../../lib/portfolio/closed";
import {
  formatDuration,
  formatQuantity,
  formatSignedUsdc,
  formatSignedUsdcFine,
  formatUsdc,
  pnlColor,
} from "../../lib/portfolio/format";
import { PORTFOLIO_HINTS } from "../../lib/portfolio/hints";
import type { ClosedPosition, Loadable, PortfolioPeriod } from "../../lib/portfolio/model";
import { PERIOD_LABELS } from "../../lib/portfolio/periods";
import { tokens } from "../../styles/tokens";
import { DataTable, DataTableEmpty, DataTableScroll } from "../DataTable";
import { DateTimeCell } from "../DateTimeCell";
import { LoadMoreButton } from "../LoadMoreButton";
import { Skeleton } from "../Skeleton";
import { Metric } from "./Metric";
import { PortfolioCard } from "./PortfolioCard";
import { SideBadge } from "./SideBadge";

const PAGE_SIZE = 20;

const formatProfitFactor = (value: number | null): string => {
  if (value === null) return "—";
  return Number.isFinite(value) ? value.toFixed(2) : "∞";
};

const describe = (position: ClosedPosition): string =>
  `${formatInstrumentSuffix(position.instrument)}${position.isLong === null ? "" : position.isLong ? " · Long" : " · Short"}`;

interface ClosedPositionsCardProps {
  closed: Loadable<ClosedPosition[]>;
  period: PortfolioPeriod;
}

/** How the period's closed positions went, then each of them, newest first. */
export const ClosedPositionsCard = ({ closed, period }: ClosedPositionsCardProps) => {
  const [visible, setVisible] = useState(PAGE_SIZE);
  const summary = useMemo(() => (closed.data ? summarizePerformance(closed.data) : null), [closed.data]);
  const count = summary?.positions.length ?? 0;

  return (
    <PortfolioCard
      title={`Closed positions · ${PERIOD_LABELS[period]}`}
      hint={PORTFOLIO_HINTS.closedPositions}
      trailing={
        summary && count > 0 ? (
          <span style={{ color: pnlColor(summary.net) }}>{formatSignedUsdc(summary.net)} USDC</span>
        ) : null
      }
    >
      {closed.isLoading ? (
        <Skeleton height={200} />
      ) : !summary || count === 0 ? (
        <DataTableEmpty>
          {closed.isError ? "Closed positions are unavailable right now." : "No positions closed in this period."}
        </DataTableEmpty>
      ) : (
        <>
          <Stats>
            <Metric
              label="Win rate"
              hint={PORTFOLIO_HINTS.winRate}
              value={summary.winRate === null ? "—" : `${Math.round(summary.winRate * 100)}%`}
              sub={`${summary.wins} won · ${summary.losses} lost · ${count} closed`}
            />
            <Metric
              label="Avg win"
              value={summary.avgWin === null ? "—" : formatSignedUsdc(summary.avgWin)}
              color={pnlColor(summary.avgWin)}
            />
            <Metric
              label="Avg loss"
              value={summary.avgLoss === null ? "—" : formatSignedUsdc(summary.avgLoss)}
              color={pnlColor(summary.avgLoss)}
            />
            <Metric
              label="Profit factor"
              hint={PORTFOLIO_HINTS.profitFactor}
              value={formatProfitFactor(summary.profitFactor)}
            />
            <Metric
              label="Best"
              value={summary.best ? formatSignedUsdc(summary.best.net) : "—"}
              color={pnlColor(summary.best?.net ?? null)}
              sub={summary.best ? describe(summary.best) : undefined}
            />
            <Metric
              label="Worst"
              value={summary.worst ? formatSignedUsdc(summary.worst.net) : "—"}
              color={pnlColor(summary.worst?.net ?? null)}
              sub={summary.worst ? describe(summary.worst) : undefined}
            />
            <Metric
              label="Avg holding time"
              value={summary.avgHoldSeconds === null ? "—" : formatDuration(summary.avgHoldSeconds)}
            />
          </Stats>

          <DataTableScroll>
            <DataTable>
              <thead>
                <tr>
                  <th>Closed</th>
                  <th>Instrument</th>
                  <th>Side</th>
                  <th className="num">Size</th>
                  <th className="num">Entry</th>
                  <th className="num">Exit</th>
                  <th className="num">Held</th>
                  <th className="num">Fees</th>
                  <th className="num">Funding</th>
                  <th className="num">Net PnL</th>
                </tr>
              </thead>
              <tbody>
                {summary.positions.slice(0, visible).map((position) => (
                  <tr key={position.id}>
                    <td>
                      <DateTimeCell timestamp={position.closedAt} showSeconds={false} />
                    </td>
                    <td>
                      <Instrument>
                        {formatInstrumentSuffix(position.instrument)}
                        {position.liquidated && <Tag style={{ color: tokens.trading.short }}>Liquidated</Tag>}
                        {position.settled && <Tag style={{ color: tokens.trading.info }}>Settled</Tag>}
                      </Instrument>
                    </td>
                    <td>{position.isLong === null ? "—" : <SideBadge isLong={position.isLong} />}</td>
                    <td className="num">{formatQuantity(position.size, position.quantityScale)}</td>
                    <td className="num">{formatUsdc(position.entryPrice)}</td>
                    <td className="num">{formatUsdc(position.exitPrice)}</td>
                    <td className="num">{formatDuration(position.closedAt - position.openedAt)}</td>
                    <td className="num">{position.fees === 0n ? "—" : formatSignedUsdcFine(-position.fees)}</td>
                    <td className="num">
                      {position.venue === "futures" ? "—" : formatSignedUsdcFine(position.funding)}
                    </td>
                    <td className="num" style={{ color: pnlColor(position.net), fontWeight: 600 }}>
                      {formatSignedUsdc(position.net)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </DataTableScroll>
          <LoadMoreButton hasMore={visible < count} onClick={() => setVisible((shown) => shown + PAGE_SIZE)} />
        </>
      )}
    </PortfolioCard>
  );
};

const Stats = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 1rem 1.25rem;
  align-items: start;
  padding-bottom: 0.25rem;
`;

const Instrument = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  white-space: nowrap;
`;

const Tag = styled.span`
  font-size: 0.65rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.03em;
`;
