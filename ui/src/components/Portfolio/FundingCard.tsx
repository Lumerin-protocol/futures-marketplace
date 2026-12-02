import { styled } from "next-yak";
import { useMemo, useState } from "react";
import { formatSignedUsdcFine, pnlColor } from "../../lib/portfolio/format";
import { fundingByDay, summarizeFunding } from "../../lib/portfolio/funding";
import { PORTFOLIO_HINTS } from "../../lib/portfolio/hints";
import type { FundingEvent, Loadable, PortfolioPeriod } from "../../lib/portfolio/model";
import { PERIOD_LABELS } from "../../lib/portfolio/periods";
import { tokens } from "../../styles/tokens";
import { DataTable, DataTableEmpty, DataTableScroll } from "../DataTable";
import { DateTimeCell } from "../DateTimeCell";
import { LoadMoreButton } from "../LoadMoreButton";
import { SegmentedControl } from "../SegmentedControl";
import { Skeleton } from "../Skeleton";
import { PortfolioCard } from "./PortfolioCard";
import { TxHashLink } from "./TxHashLink";

const PAGE_SIZE = 20;

type FundingView = "settlements" | "daily";

const VIEW_OPTIONS = [
  { value: "settlements", label: "Settlements" },
  { value: "daily", label: "By day" },
] as const satisfies readonly { value: FundingView; label: string }[];

const formatDay = (day: number): string =>
  new Date(day * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

interface FundingCardProps {
  funding: Loadable<FundingEvent[]>;
  period: PortfolioPeriod;
  /** Accrued since the last settlement and not in any row yet. */
  unsettled: bigint | null;
}

/** Every Perpetuals funding settlement in the period, newest first, or summed per day. */
export const FundingCard = ({ funding, period, unsettled }: FundingCardProps) => {
  const [view, setView] = useState<FundingView>("settlements");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const summary = useMemo(() => (funding.data ? summarizeFunding(funding.data) : null), [funding.data]);
  const days = useMemo(() => (funding.data ? fundingByDay(funding.data) : []), [funding.data]);
  const count = summary?.rows.length ?? 0;
  const shown = view === "settlements" ? count : days.length;

  const changeView = (next: FundingView) => {
    setView(next);
    setVisible(PAGE_SIZE);
  };

  return (
    <PortfolioCard
      title={`Funding · ${PERIOD_LABELS[period]}`}
      hint={PORTFOLIO_HINTS.funding}
      trailing={
        summary && count > 0 ? (
          <span style={{ color: pnlColor(summary.net) }}>{formatSignedUsdcFine(summary.net)} USDC</span>
        ) : null
      }
    >
      {summary && count > 0 && (
        <Toolbar>
          <Summary>
            <span>Received {formatSignedUsdcFine(summary.received)}</span>
            <span>Paid {formatSignedUsdcFine(-summary.paid)}</span>
            <span>
              {count} {count === 1 ? "settlement" : "settlements"}
            </span>
          </Summary>
          <SegmentedControl label="Funding view" options={VIEW_OPTIONS} value={view} onChange={changeView} />
        </Toolbar>
      )}
      {unsettled !== null && unsettled !== 0n && (
        <Accruing>
          Accruing now <strong style={{ color: pnlColor(unsettled) }}>{formatSignedUsdcFine(unsettled)}</strong>{" "}
          USDC, settled with the next trade on the position.
        </Accruing>
      )}

      {funding.isLoading ? (
        <Skeleton height={160} />
      ) : !summary || count === 0 ? (
        <DataTableEmpty>
          {funding.isError ? "Funding history is unavailable right now." : "No funding settled in this period."}
        </DataTableEmpty>
      ) : (
        <>
          <DataTableScroll>
            {view === "settlements" ? (
              <DataTable>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Direction</th>
                    <th className="num">Amount (USDC)</th>
                    <th className="num">Running total</th>
                    <th>Tx</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.rows.slice(0, visible).map((row) => (
                    <tr key={row.id}>
                      <td>
                        <DateTimeCell timestamp={row.time} showSeconds={false} />
                      </td>
                      <td>{row.amount > 0n ? "Received" : "Paid"}</td>
                      <td className="num" style={{ color: pnlColor(row.amount), fontWeight: 600 }}>
                        {formatSignedUsdcFine(row.amount)}
                      </td>
                      <td className="num" style={{ color: pnlColor(row.runningTotal) }}>
                        {formatSignedUsdcFine(row.runningTotal)}
                      </td>
                      <td>
                        <TxHashLink hash={row.txHash} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            ) : (
              <DataTable>
                <thead>
                  <tr>
                    <th>Day (UTC)</th>
                    <th className="num">Settlements</th>
                    <th className="num">Received</th>
                    <th className="num">Paid</th>
                    <th className="num">Net (USDC)</th>
                    <th className="num">Running total</th>
                  </tr>
                </thead>
                <tbody>
                  {days.slice(0, visible).map((row) => (
                    <tr key={row.day}>
                      <td>{formatDay(row.day)}</td>
                      <td className="num">{row.count.toLocaleString("en-US")}</td>
                      <td className="num">{row.received === 0n ? "—" : formatSignedUsdcFine(row.received)}</td>
                      <td className="num">{row.paid === 0n ? "—" : formatSignedUsdcFine(-row.paid)}</td>
                      <td className="num" style={{ color: pnlColor(row.net), fontWeight: 600 }}>
                        {formatSignedUsdcFine(row.net)}
                      </td>
                      <td className="num" style={{ color: pnlColor(row.runningTotal) }}>
                        {formatSignedUsdcFine(row.runningTotal)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            )}
          </DataTableScroll>
          <LoadMoreButton hasMore={visible < shown} onClick={() => setVisible((current) => current + PAGE_SIZE)} />
        </>
      )}
    </PortfolioCard>
  );
};

const Toolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
`;

const Summary = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  font-size: 0.75rem;
  color: ${tokens.text.muted};
  font-variant-numeric: tabular-nums;
`;

const Accruing = styled.div`
  font-size: 0.75rem;
  line-height: 1.4;
  color: ${tokens.text.secondary};

  strong {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
`;
