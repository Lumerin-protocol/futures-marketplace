import { formatInstrumentSuffix } from "../../lib/instruments";
import { ACTIVITY_LABELS } from "../../lib/portfolio/activity";
import { formatQuantity, formatSignedUsdc, formatUsdc, pnlColor } from "../../lib/portfolio/format";
import { PORTFOLIO_HINTS } from "../../lib/portfolio/hints";
import type { ActivityItem, ActivityKind, Loadable } from "../../lib/portfolio/model";
import { tokens } from "../../styles/tokens";
import { DataTable, DataTableEmpty, DataTableScroll } from "../DataTable";
import { DateTimeCell } from "../DateTimeCell";
import { Skeleton } from "../Skeleton";
import { PortfolioCard } from "./PortfolioCard";
import { TxHashLink } from "./TxHashLink";

/** Forced exits stand out; everything else reads as a plain event. */
const kindColor = (kind: ActivityKind): string | undefined => {
  if (kind === "liquidated") return tokens.trading.short;
  if (kind === "settled") return tokens.trading.info;
  return undefined;
};

export const RecentActivityCard = ({ activity }: { activity: Loadable<ActivityItem[]> }) => {
  const rows = activity.data;

  return (
    <PortfolioCard title="Recent activity" hint={PORTFOLIO_HINTS.recentActivity}>
      {activity.isLoading ? (
        <Skeleton height={160} />
      ) : !rows || rows.length === 0 ? (
        <DataTableEmpty>{activity.isError ? "Activity is unavailable right now." : "No trades yet."}</DataTableEmpty>
      ) : (
        <DataTableScroll>
          <DataTable>
            <thead>
              <tr>
                <th>Time</th>
                <th>Event</th>
                <th>Instrument</th>
                <th>Side</th>
                <th className="num">Size</th>
                <th className="num">Price</th>
                <th className="num">Fee</th>
                <th className="num">Realized PnL</th>
                <th>Tx</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((item) => (
                <tr key={item.id}>
                  <td>
                    <DateTimeCell timestamp={item.time} showSeconds={false} />
                  </td>
                  <td style={{ color: kindColor(item.kind), fontWeight: 500 }}>{ACTIVITY_LABELS[item.kind]}</td>
                  <td>{formatInstrumentSuffix(item.instrument)}</td>
                  <td>{item.quantity > 0n ? "Buy" : "Sell"}</td>
                  <td className="num">{formatQuantity(item.quantity, item.quantityScale)}</td>
                  <td className="num">{formatUsdc(item.price)}</td>
                  <td className="num">{item.fee === 0n ? "—" : formatUsdc(item.fee)}</td>
                  <td className="num" style={{ color: pnlColor(item.realizedPnl) }}>
                    {item.realizedPnl === 0n ? "—" : formatSignedUsdc(item.realizedPnl)}
                  </td>
                  <td>
                    <TxHashLink hash={item.txHash} />
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </DataTableScroll>
      )}
    </PortfolioCard>
  );
};