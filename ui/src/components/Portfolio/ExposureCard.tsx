import { styled } from "next-yak";
import { formatInstrumentSuffix } from "../../lib/instruments";
import { formatHashrate, formatUsdc } from "../../lib/portfolio/format";
import { PORTFOLIO_HINTS } from "../../lib/portfolio/hints";
import type { Loadable, PortfolioLeg, PortfolioRiskSummary } from "../../lib/portfolio/model";
import { tokens } from "../../styles/tokens";
import { DataTableEmpty } from "../DataTable";
import { Skeleton } from "../Skeleton";
import { PortfolioCard } from "./PortfolioCard";

interface ExposureCardProps {
  legs: Loadable<PortfolioLeg[]>;
  risk: Loadable<PortfolioRiskSummary>;
}

/** Each position's share of gross notional, long and short apart. */
export const ExposureCard = ({ legs, risk }: ExposureCardProps) => {
  const exposure = risk.data?.exposure;
  const rows = (legs.data ?? []).filter((leg) => !leg.isSettled && leg.exposure !== 0n);
  const gross = exposure?.gross ?? 0n;

  return (
    <PortfolioCard
      title="Exposure by instrument"
      hint={PORTFOLIO_HINTS.exposureByInstrument}
      trailing={exposure && gross > 0n ? `Gross ${formatUsdc(gross)}` : null}
    >
      {legs.isLoading || risk.isLoading ? (
        <Skeleton height={120} />
      ) : rows.length === 0 || gross === 0n ? (
        <DataTableEmpty>No market exposure.</DataTableEmpty>
      ) : (
        <>
          <Rows>
            {rows.map((leg) => {
              const isLong = leg.exposure > 0n;
              const notional = isLong ? leg.exposure : -leg.exposure;
              const share = Number(notional) / Number(gross);
              const hashrate = Number(leg.netQuantity) / Number(leg.quantityScale);
              return (
                <Row key={leg.id}>
                  <RowHead>
                    <span>
                      {formatInstrumentSuffix(leg.instrument)} · {isLong ? "Long" : "Short"}
                    </span>
                    <span>{formatUsdc(notional)}</span>
                  </RowHead>
                  <Track>
                    <Fill
                      style={{
                        width: `${Math.max(share * 100, 1)}%`,
                        backgroundColor: isLong ? tokens.trading.long : tokens.trading.short,
                      }}
                    />
                  </Track>
                  <RowFoot>
                    {formatHashrate(Math.abs(hashrate))} · {(share * 100).toFixed(1)}% of gross
                  </RowFoot>
                </Row>
              );
            })}
          </Rows>
          {exposure && (
            <Totals>
              <span>Long {formatUsdc(exposure.long)}</span>
              <span>Short {formatUsdc(exposure.short)}</span>
              <span>Net {formatHashrate(exposure.netHashrate, true)}</span>
            </Totals>
          )}
        </>
      )}
    </PortfolioCard>
  );
};

const Rows = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
`;

const Row = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
`;

const RowHead = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  font-size: 0.8rem;
  color: ${tokens.text.onDark};
  font-variant-numeric: tabular-nums;
`;

const Track = styled.div`
  height: 6px;
  border-radius: ${tokens.radius.full};
  background-color: ${tokens.overlay.white05};
  overflow: hidden;
`;

const Fill = styled.div`
  height: 100%;
  border-radius: ${tokens.radius.full};
`;

const RowFoot = styled.div`
  font-size: 0.7rem;
  color: ${tokens.text.muted};
  font-variant-numeric: tabular-nums;
`;

const Totals = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  margin-top: auto;
  padding-top: 0.5rem;
  border-top: 1px solid ${tokens.overlay.white05};
  font-size: 0.75rem;
  color: ${tokens.text.secondary};
  font-variant-numeric: tabular-nums;
`;
