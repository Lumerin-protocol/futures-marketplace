import { styled } from "next-yak";
import { useMemo, useState } from "react";
import { formatSignedUsdc, pnlColor } from "../../lib/portfolio/format";
import { summarizeFunding } from "../../lib/portfolio/funding";
import { PORTFOLIO_HINTS } from "../../lib/portfolio/hints";
import type { FundingEvent, Loadable, PortfolioPeriod } from "../../lib/portfolio/model";
import { PERIOD_LABELS } from "../../lib/portfolio/periods";
import { tokens } from "../../styles/tokens";
import { DataTable, DataTableEmpty, DataTableScroll } from "../DataTable";
import { DateTimeCell } from "../DateTimeCell";
import { LoadMoreButton } from "../LoadMoreButton";
import { Skeleton } from "../Skeleton";
import { PortfolioCard } from "./PortfolioCard";
import { TxHashLink } from "./TxHashLink";

const PAGE_SIZE = 20;

interface FundingCardProps {
  funding: Loadable<FundingEvent[]>;
  period: PortfolioPeriod;
  /** Accrued since the last settlement and not in any row yet. */
  unsettled: bigint | null;
}

/** Every Perpetuals funding settlement in the period, newest first. */
export const FundingCard = ({ funding, period, unsettled }: FundingCardProps) => {
  const [visible, setVisible] = useState(PAGE_SIZE);
  const summary = useMemo(() => (funding.data ? summarizeFunding(funding.data) : null), [funding.data]);
  const count = summary?.rows.length ?? 0;

  return (
    <PortfolioCard
      title={`Funding · ${PERIOD_LABELS[period]}`}
      hint={PORTFOLIO_HINTS.funding}
      trailing={
        summary && count > 0 ? (
          <span style={{ color: pnlColor(summary.net) }}>{formatSignedUsdc(summary.net)} USDC</span>
        ) : null
      }
    >
      {summary && count > 0 && (
        <Summary>
          <span>Received {formatSignedUsdc(summary.received)}</span>
          <span>Paid {formatSignedUsdc(-summary.paid)}</span>
          <span>
            {count} {count === 1 ? "settlement" : "settlements"}
          </span>
        </Summary>
      )}
      {unsettled !== null && unsettled !== 0n && (
        <Accruing>
          Accruing now <strong style={{ color: pnlColor(unsettled) }}>{formatSignedUsdc(unsettled)}</strong> USDC,
          settled with the next trade on the position.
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
                      {formatSignedUsdc(row.amount)}
                    </td>
                    <td className="num" style={{ color: pnlColor(row.runningTotal) }}>
                      {formatSignedUsdc(row.runningTotal)}
                    </td>
                    <td>
                      <TxHashLink hash={row.txHash} />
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
