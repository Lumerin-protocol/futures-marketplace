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

/** One UTC day of settlements. */
export interface FundingDay {
  /** Unix seconds of the UTC midnight that starts the day. */
  day: number;
  count: number;
  received: bigint;
  /** A magnitude. */
  paid: bigint;
  net: bigint;
  /** Net funding from the period start to the end of this day. */
  runningTotal: bigint;
}

const DAY_SECONDS = 86_400;

/** Settlements summed per UTC day, newest day first: an active account settles at every trade. */
export function fundingByDay(events: readonly FundingEvent[]): FundingDay[] {
  const days = new Map<number, FundingDay>();
  for (const event of events) {
    const day = Math.floor(event.time / DAY_SECONDS) * DAY_SECONDS;
    const row = days.get(day) ?? { day, count: 0, received: 0n, paid: 0n, net: 0n, runningTotal: 0n };
    row.count += 1;
    if (event.amount > 0n) row.received += event.amount;
    else row.paid -= event.amount;
    row.net += event.amount;
    days.set(day, row);
  }
  let running = 0n;
  const chronological = [...days.values()].sort((a, b) => a.day - b.day);
  for (const row of chronological) {
    running += row.net;
    row.runningTotal = running;
  }
  return chronological.reverse();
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
