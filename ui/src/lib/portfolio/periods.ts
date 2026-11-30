import type { PortfolioPeriod } from "./model";

export const PORTFOLIO_PERIODS: readonly PortfolioPeriod[] = ["7d", "30d", "90d", "ytd"];

export const DEFAULT_PORTFOLIO_PERIOD: PortfolioPeriod = "30d";

export const PERIOD_LABELS: Record<PortfolioPeriod, string> = {
  "7d": "7D",
  "30d": "30D",
  "90d": "90D",
  ytd: "YTD",
};

const HOUR_SECONDS = 3_600;
const DAY_SECONDS = 86_400;

const ROLLING_DAYS: Record<Exclude<PortfolioPeriod, "ytd">, number> = {
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

/** Days between chart samples, so every period draws about 30–50 points. */
const SAMPLE_STEP_DAYS: Record<PortfolioPeriod, number> = {
  "7d": 1,
  "30d": 1,
  "90d": 3,
  ytd: 7,
};

/** The `?range=` value, or the default when it names no period. */
export function parsePortfolioPeriod(value: string | null): PortfolioPeriod {
  return PORTFOLIO_PERIODS.find((period) => period === value) ?? DEFAULT_PORTFOLIO_PERIOD;
}

/** `nowMs` floored to the hour: stable within the hour, so it can sit in a query key. */
export function hourBucketMs(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / 1000 / HOUR_SECONDS) * HOUR_SECONDS * 1000;
}

/**
 * Unix-seconds start of a period.
 *
 * Rolling periods start on the hour, exactly as `windowCutoffSeconds` does, so the
 * 30D figure here matches the trading page's header to the cent. YTD starts at
 * midnight UTC on 1 January.
 */
export function periodStart(period: PortfolioPeriod, nowMs: number = Date.now()): number {
  if (period === "ytd") return Date.UTC(new Date(nowMs).getUTCFullYear(), 0, 1) / 1000;
  return hourBucketMs(nowMs) / 1000 - ROLLING_DAYS[period] * DAY_SECONDS;
}

/**
 * When the cumulative chart samples the account: the period start, then UTC
 * midnights `SAMPLE_STEP_DAYS` apart, strictly before now. Each becomes one aliased
 * baseline row in the request, so the request stays the same size however much the
 * account has traded.
 */
export function sampleTimes(period: PortfolioPeriod, nowMs: number = Date.now()): number[] {
  const start = periodStart(period, nowMs);
  const now = Math.floor(nowMs / 1000);
  const step = SAMPLE_STEP_DAYS[period] * DAY_SECONDS;
  const times = [start];
  let t = Math.ceil(start / DAY_SECONDS) * DAY_SECONDS;
  if (t === start) t += step;
  for (; t < now; t += step) times.push(t);
  return times;
}
