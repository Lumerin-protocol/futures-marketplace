import { styled } from "next-yak";
import { useState } from "react";
import { formatInstrumentSuffix, instrumentKindLabel } from "../../lib/instruments";
import { formatQuantity, formatUsdc } from "../../lib/portfolio/format";
import { PORTFOLIO_HINTS } from "../../lib/portfolio/hints";
import type { Loadable, PortfolioOrders } from "../../lib/portfolio/model";
import { tokens } from "../../styles/tokens";
import { DataTable, DataTableEmpty, DataTableScroll } from "../DataTable";
import { DateTimeCell } from "../DateTimeCell";
import { LoadMoreButton } from "../LoadMoreButton";
import { Skeleton } from "../Skeleton";
import { PortfolioCard } from "./PortfolioCard";
import { SideBadge } from "./SideBadge";

const PAGE_SIZE = 20;

/** Resting orders on both venues and the initial margin they hold. */
export const OpenOrdersCard = ({ orders }: { orders: Loadable<PortfolioOrders> }) => {
  const [visible, setVisible] = useState(PAGE_SIZE);
  const rows = orders.data?.orders ?? [];
  const marginHeld = orders.data?.marginHeld ?? null;
  const notional = rows.reduce((sum, order) => sum + order.notional, 0n);

  return (
    <PortfolioCard
      title="Open orders"
      hint={PORTFOLIO_HINTS.openOrders}
      trailing={rows.length > 0 ? `${rows.length} open · ${formatUsdc(notional)} USDC` : null}
    >
      {orders.isLoading ? (
        <Skeleton height={120} />
      ) : rows.length === 0 ? (
        <DataTableEmpty>{orders.isError ? "Orders are unavailable right now." : "No open orders."}</DataTableEmpty>
      ) : (
        <>
          {marginHeld !== null && (
            <Note>
              They hold <strong>{formatUsdc(marginHeld)} USDC</strong> of initial margin until they fill or are
              cancelled.
            </Note>
          )}
          <DataTableScroll>
            <DataTable>
              <thead>
                <tr>
                  <th>Instrument</th>
                  <th>Side</th>
                  <th className="num">Price</th>
                  <th className="num">Remaining</th>
                  <th className="num">Filled</th>
                  <th className="num">Notional</th>
                  <th>Placed</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, visible).map((order) => (
                  <tr key={order.id}>
                    <td>
                      <Instrument>
                        <span>{formatInstrumentSuffix(order.instrument)}</span>
                        <small>{instrumentKindLabel(order.instrument)}</small>
                      </Instrument>
                    </td>
                    <td>
                      <SideBadge isLong={order.isBuy} label={order.isBuy ? "Buy" : "Sell"} />
                    </td>
                    <td className="num">{formatUsdc(order.price)}</td>
                    <td className="num">{formatQuantity(order.remaining, order.quantityScale)}</td>
                    <td className="num">
                      {order.filled === 0n
                        ? "—"
                        : `${formatQuantity(order.filled, order.quantityScale)} / ${formatQuantity(order.original, order.quantityScale)}`}
                    </td>
                    <td className="num">{formatUsdc(order.notional)}</td>
                    <td>
                      <DateTimeCell timestamp={order.createdAt} showSeconds={false} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </DataTableScroll>
          <LoadMoreButton hasMore={visible < rows.length} onClick={() => setVisible((shown) => shown + PAGE_SIZE)} />
        </>
      )}
    </PortfolioCard>
  );
};

const Note = styled.div`
  font-size: 0.75rem;
  line-height: 1.4;
  color: ${tokens.text.secondary};

  strong {
    font-weight: 600;
    color: ${tokens.text.onDark};
    font-variant-numeric: tabular-nums;
  }
`;

const Instrument = styled.span`
  display: flex;
  flex-direction: column;
  gap: 0.1rem;

  small {
    font-size: 0.7rem;
    color: ${tokens.text.muted};
  }
`;
