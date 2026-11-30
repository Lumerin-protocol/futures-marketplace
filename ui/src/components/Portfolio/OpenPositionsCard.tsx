import { styled } from "next-yak";
import { formatInstrumentSuffix, instrumentKindLabel } from "../../lib/instruments";
import { formatQuantity, formatSignedUsdc, formatUsdc, pnlColor } from "../../lib/portfolio/format";
import { PORTFOLIO_HINTS } from "../../lib/portfolio/hints";
import type { Loadable, PortfolioLeg } from "../../lib/portfolio/model";
import { tokens } from "../../styles/tokens";
import { DataTable, DataTableEmpty, DataTableScroll } from "../DataTable";
import { Skeleton } from "../Skeleton";
import { PortfolioCard } from "./PortfolioCard";
import { SideBadge } from "./SideBadge";

export const OpenPositionsCard = ({ legs }: { legs: Loadable<PortfolioLeg[]> }) => {
  const rows = legs.data;

  return (
    <PortfolioCard
      title="Open positions"
      hint={PORTFOLIO_HINTS.openPositions}
      trailing={rows && rows.length > 0 ? `${rows.length} open` : null}
    >
      {legs.isLoading ? (
        <Skeleton height={120} />
      ) : !rows || rows.length === 0 ? (
        <DataTableEmpty>{legs.isError ? "Positions are unavailable right now." : "No open positions."}</DataTableEmpty>
      ) : (
        <DataTableScroll>
          <DataTable>
            <thead>
              <tr>
                <th>Instrument</th>
                <th>Side</th>
                <th className="num">Size (PH/s·day)</th>
                <th className="num">Entry</th>
                <th className="num">Mark</th>
                <th className="num">Unrealized PnL</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((leg) => (
                <tr key={leg.id}>
                  <td>
                    <Instrument>
                      <span>{formatInstrumentSuffix(leg.instrument)}</span>
                      <small>
                        {instrumentKindLabel(leg.instrument)}
                        {leg.isSettled ? " · settlement price pinned" : ""}
                      </small>
                    </Instrument>
                  </td>
                  <td>
                    <SideBadge isLong={leg.netQuantity > 0n} />
                  </td>
                  <td className="num">{formatQuantity(leg.netQuantity, leg.quantityScale)}</td>
                  <td className="num">{formatUsdc(leg.entryPrice)}</td>
                  <td className="num">{formatUsdc(leg.markPrice)}</td>
                  <td className="num" style={{ color: pnlColor(leg.unrealizedPnl), fontWeight: 600 }}>
                    {formatSignedUsdc(leg.unrealizedPnl)}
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

const Instrument = styled.span`
  display: flex;
  flex-direction: column;
  gap: 0.1rem;

  small {
    font-size: 0.7rem;
    color: ${tokens.text.muted};
  }
`;
