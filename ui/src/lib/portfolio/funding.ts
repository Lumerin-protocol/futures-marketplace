import type { FundingEvent } from "./model";

/** A settlement with the period's running total after it. */
export interface FundingRow extends FundingEvent {
  /** Net funding from the period start up to and including this settlement. */
  runningTotal: bigint;
}

export interface FundingSummary {
  /** Newest first. */
  rows: FundingRow[];
  received: bigint;
  /** A magnitude. */
  paid: bigint;
  /** `received − paid`: what the realized figures count as funding. */
  net: bigint;
}

/** The funding table's rows and totals, in whatever order the events arrive. */
export function summarizeFunding(events: readonly FundingEvent[]): FundingSummary {
  const chronological = [...events].sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
  let received = 0n;
  let paid = 0n;
  let running = 0n;
  const rows = chronological.map((event) => {
    if (event.amount > 0n) received += event.amount;
    else paid -= event.amount;
    running += event.amount;
    return { ...event, runningTotal: running };
  });
  return { rows: rows.reverse(), received, paid, net: running };
}
