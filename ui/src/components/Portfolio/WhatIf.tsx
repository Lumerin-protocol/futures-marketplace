import { styled } from "next-yak";
import { type ReactNode, useState } from "react";
import { formatMarginRatio } from "../../lib/marginRisk";
import { formatSignedPercent, formatSignedUsdc, formatUsdc, pnlColor } from "../../lib/portfolio/format";
import { PORTFOLIO_HINTS } from "../../lib/portfolio/hints";
import type { Loadable, PortfolioRiskSummary, ScenarioRow } from "../../lib/portfolio/model";
import { tierRuns } from "../../lib/portfolio/risk";
import { alpha } from "../../styles/color-utils";
import { tokens } from "../../styles/tokens";
import { Skeleton } from "../Skeleton";
import { Tooltip } from "../Tooltip";
import { Metric } from "./Metric";
import { TIER_LABELS, tierColor } from "./tier";

/** Where the slider starts, in percent, against the account's net exposure. */
const DEFAULT_MOVE = 10;

/** Half the thumb's width: the thumb's centre runs this far inside either end of the input. */
const THUMB_HALF = 7;

/** Axis labels closer than this, in percent of the range, would overlap. */
const LABEL_GAP = 9;

const toPercent = (move: number) => Math.round(move * 100);

/** No position or order reacts to the index, so every move would read the same. */
const isFlat = (rows: readonly ScenarioRow[]) =>
  rows.every((row) => row.pnlChange === 0n && row.maintenanceMargin === 0n);

/** The bar's background: each tier's band, its edges halfway between neighbouring rows. */
function bandsGradient(rows: readonly ScenarioRow[]): string {
  const last = rows.length - 1;
  const edge = (index: number) => (index / last) * 100;
  const stops = tierRuns(rows).map(({ tier, start, end }) => {
    const from = start === 0 ? 0 : edge(start - 0.5);
    const to = end === last ? 100 : edge(end + 0.5);
    return `${alpha(tierColor(tier), 0.55)} ${from}% ${to}%`;
  });
  return `linear-gradient(to right, ${stops.join(", ")})`;
}

interface AxisLabel {
  percent: number;
  text: string;
  color?: string;
}

interface WhatIfProps {
  scenarios: Loadable<ScenarioRow[]>;
  /** For the liquidation mark and the side the slider starts on. */
  risk: PortfolioRiskSummary | null;
}

/**
 * Drag the hashprice index and read the account at that price. The bar under the
 * thumb shows the margin status at every move, so how far the account is from
 * trouble reads at a glance before anything is dragged.
 */
export const WhatIf = ({ scenarios, risk }: WhatIfProps) => {
  const [selected, setSelected] = useState<number | null>(null);
  const rows = scenarios.data;

  if (scenarios.isLoading) return <Skeleton height={110} />;
  if (!rows || rows.length < 2) return null;

  const heading = (trailing?: ReactNode) => (
    <Header>
      <Tooltip title={PORTFOLIO_HINTS.scenarios} arrow placement="top">
        <Label>What if hashprice moves</Label>
      </Tooltip>
      {trailing}
    </Header>
  );

  if (isFlat(rows)) {
    return (
      <Section>
        {heading()}
        <Quiet>No open positions or orders, so a price move changes nothing.</Quiet>
      </Section>
    );
  }

  const first = toPercent(rows[0].move);
  const last = toPercent(rows[rows.length - 1].move);
  const move = Math.min(last, Math.max(first, selected ?? (risk && risk.exposure.net < 0n ? DEFAULT_MOVE : -DEFAULT_MOVE)));
  const row = rows[move - first];
  const at = (percent: number) =>
    `calc(${THUMB_HALF}px + (100% - ${2 * THUMB_HALF}px) * ${(percent - first) / (last - first)})`;

  const liquidation =
    risk && !risk.alreadyUnderwater && risk.distanceToLiquidation !== null
      ? toPercent(risk.distanceToLiquidation)
      : null;
  const liquidationInRange = liquidation !== null && liquidation >= first && liquidation <= last;

  // Most important first: a label too close to one already placed is dropped.
  const candidates: AxisLabel[] = [
    ...(liquidationInRange ? [{ percent: liquidation, text: `Liq. ${formatSignedPercent(liquidation / 100, 0)}`, color: tokens.trading.short }] : []),
    { percent: 0, text: "Now" },
    { percent: first, text: formatSignedPercent(first / 100, 0) },
    { percent: last, text: formatSignedPercent(last / 100, 0) },
  ];
  const labels: AxisLabel[] = [];
  for (const label of candidates) {
    if (!labels.some((other) => Math.abs(other.percent - label.percent) < LABEL_GAP)) labels.push(label);
  }

  return (
    <Section>
      {heading(
        <Selected>{move === 0 ? "Now" : `${formatSignedPercent(row.move, 0)} → ${formatUsdc(row.index)}`}</Selected>,
      )}
      <Track>
        <Bar style={{ background: bandsGradient(rows) }} />
        <Mark style={{ left: at(0), backgroundColor: tokens.text.onDark }} />
        {liquidationInRange && <Mark style={{ left: at(liquidation), backgroundColor: tokens.trading.short }} />}
        <Range
          type="range"
          min={first}
          max={last}
          step={1}
          value={move}
          onChange={(event) => setSelected(Number(event.target.value))}
          aria-label="Hashprice index move, in percent"
          aria-valuetext={`${formatSignedPercent(row.move, 0)}: hashprice ${formatUsdc(row.index)}, ${TIER_LABELS[row.tier]}`}
        />
      </Track>
      <Axis aria-hidden="true">
        {labels.map((label) => (
          <AxisText
            key={label.text}
            style={{ left: at(label.percent), color: label.color, fontWeight: label.color ? 600 : undefined }}
          >
            {label.text}
          </AxisText>
        ))}
      </Axis>
      <Readout>
        <Metric label="PnL change" value={formatSignedUsdc(row.pnlChange)} color={pnlColor(row.pnlChange)} />
        <Metric label="Equity" value={formatUsdc(row.equity)} />
        <Metric
          label="Margin ratio"
          value={row.ratioPercent === null ? "—" : formatMarginRatio(row.ratioPercent)}
          color={tierColor(row.tier)}
          sub={TIER_LABELS[row.tier]}
        />
      </Readout>
    </Section>
  );
};

const Section = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-top: auto;
  padding-top: 0.875rem;
  border-top: 1px solid ${tokens.overlay.white05};
`;

const Header = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
`;

const Label = styled.span`
  width: fit-content;
  font-size: 0.65rem;
  font-weight: 500;
  color: ${tokens.text.secondary};
  text-transform: uppercase;
  letter-spacing: 0.03em;
  cursor: help;
`;

const Selected = styled.span`
  font-size: 0.85rem;
  font-weight: 600;
  color: ${tokens.text.onDark};
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
`;

const Quiet = styled.p`
  margin: 0;
  font-size: 0.75rem;
  color: ${tokens.text.muted};
`;

const Track = styled.div`
  position: relative;
  height: 22px;
`;

const Bar = styled.div`
  position: absolute;
  top: 50%;
  left: ${THUMB_HALF}px;
  right: ${THUMB_HALF}px;
  height: 8px;
  transform: translateY(-50%);
  border-radius: ${tokens.radius.full};
`;

const Mark = styled.div`
  position: absolute;
  top: 3px;
  bottom: 3px;
  width: 2px;
  margin-left: -1px;
  border-radius: 1px;
  pointer-events: none;
`;

const Range = styled.input`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  background: transparent;
  appearance: none;
  -webkit-appearance: none;
  cursor: pointer;

  &::-webkit-slider-runnable-track {
    height: 100%;
    background: transparent;
    border: none;
  }

  &::-moz-range-track {
    height: 100%;
    background: transparent;
    border: none;
  }

  &::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: ${2 * THUMB_HALF}px;
    height: ${2 * THUMB_HALF}px;
    margin-top: 4px;
    border-radius: 50%;
    background: ${tokens.text.onDark};
    border: 2px solid ${tokens.card.bg};
    box-shadow: 0 0 0 1px ${tokens.border.default};
  }

  &::-moz-range-thumb {
    width: ${2 * THUMB_HALF}px;
    height: ${2 * THUMB_HALF}px;
    border-radius: 50%;
    background: ${tokens.text.onDark};
    border: 2px solid ${tokens.card.bg};
    box-shadow: 0 0 0 1px ${tokens.border.default};
  }

  &:focus-visible {
    outline: none;
  }

  &:focus-visible::-webkit-slider-thumb {
    box-shadow: 0 0 0 3px ${tokens.brand.blue};
  }

  &:focus-visible::-moz-range-thumb {
    box-shadow: 0 0 0 3px ${tokens.brand.blue};
  }
`;

const Axis = styled.div`
  position: relative;
  height: 0.9rem;
`;

const AxisText = styled.span`
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  font-size: 0.65rem;
  color: ${tokens.text.muted};
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
`;

const Readout = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.75rem 1rem;
  padding-top: 0.25rem;
`;
