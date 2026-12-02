import { InformationCircleIcon } from "@heroicons/react/24/outline";
import { styled } from "next-yak";
import type { PortfolioCoverage } from "../../lib/portfolio/model";
import { tokens } from "../../styles/tokens";

const DAY_SECONDS = 86_400;

const formatUtc = (seconds: number): string =>
  `${new Date(seconds * 1000).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  })} UTC`;

interface CoverageNoticeProps {
  coverage: PortfolioCoverage | null;
  /** Unix seconds the selected period starts at. */
  periodStart: number;
}

/**
 * Says when the selected period reaches back past the indexed history. The
 * indexers are re-based on some upgrades, and a figure that silently covers less
 * than its label would read as the account's whole period.
 */
export const CoverageNotice = ({ coverage, periodStart }: CoverageNoticeProps) => {
  const futures = coverage?.since.futures;
  const perps = coverage?.since.perpetual;
  const starts = [futures, perps].filter((start): start is number => start !== undefined);
  if (starts.length === 0) return null;
  const latest = Math.max(...starts);
  if (periodStart >= latest) return null;

  // Indexers deployed together start minutes apart; only a real gap is worth naming each venue for.
  const since =
    futures !== undefined && perps !== undefined && Math.abs(futures - perps) >= DAY_SECONDS
      ? `History starts ${formatUtc(futures)} on Futures and ${formatUtc(perps)} on Perpetuals.`
      : `History starts ${formatUtc(latest)}.`;

  return (
    <Notice role="note">
      <InformationCircleIcon aria-hidden="true" />
      <span>
        {since} The selected period begins earlier, so its realized PnL, chart and funding cover only the time since
        then.
      </span>
    </Notice>
  );
};

const Notice = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  font-size: 0.75rem;
  line-height: 1.45;
  color: ${tokens.text.secondary};
  background-color: ${tokens.trading.infoRowBg};
  border: 1px solid ${tokens.border.muted05};
  border-radius: ${tokens.radius.md};

  svg {
    flex-shrink: 0;
    width: 1rem;
    height: 1rem;
    margin-top: 0.05rem;
    color: ${tokens.trading.info};
  }
`;
