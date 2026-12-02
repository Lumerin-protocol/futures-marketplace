/**
 * The portfolio page's view of the account, venue-agnostic.
 *
 * Every widget reads these shapes rather than subgraph rows or contract tuples, so
 * a figure is defined once (in this folder) and the live and mock sources only have
 * to produce the same objects. Amounts are bigints in payment-token units (USDC, 6
 * decimals); quantities stay in each venue's own units and carry their scale.
 */

import type { Instrument } from "../instruments";
import type { MarginTier } from "../marginRisk";
import type { LiquidationDirection } from "../portfolioMargin";

/** Ids match `ContractMode` and `PnlVenueId`. */
export type PortfolioVenue = "futures" | "perpetual";

export type PortfolioPeriod = "7d" | "30d" | "90d" | "ytd";

/** One section's value with the state of the reads behind it. */
export interface Loadable<T> {
  /** `null` until the reads have landed, or when they failed. */
  data: T | null;
  /** Nothing to show yet and a read is in flight. */
  isLoading: boolean;
  /** A value is on screen and a background read is refreshing it. */
  isRefreshing: boolean;
  isError: boolean;
}

/** One open position, valued the way its venue values it. */
export interface PortfolioLeg {
  /** Stable row key: `perpetual`, or the futures `expirationAt`. */
  id: string;
  venue: PortfolioVenue;
  instrument: Instrument;
  /** Signed: positive = long. Whole contracts on futures, 10^6 units on perps. */
  netQuantity: bigint;
  quantityScale: bigint;
  entryPrice: bigint;
  /** The side's mark for a live leg; the pinned settlement price once recorded. */
  markPrice: bigint;
  /** The expiry's settlement price is pinned: its PnL is frozen and it carries no market risk. */
  isSettled: boolean;
  /** Signed notional at `markPrice`. */
  exposure: bigint;
  unrealizedPnl: bigint;
}

/** The account strip's figures. A field is `null` while its read is missing. */
export interface PortfolioAccount {
  /** `vault.balanceOf`. */
  collateral: bigint | null;
  /** Collateral plus unrealized PnL across venues. */
  equity: bigint | null;
  /** `max(0, collateral − IM)`: the vault's own withdrawal check. */
  available: bigint | null;
  /** Portfolio IM: what withdrawals and transfers have to leave behind. */
  initialMargin: bigint | null;
  /** Initial margin without the unrealized loss it double-counts. */
  marginUsed: bigint | null;
  maintenanceMargin: bigint | null;
  ratioPercent: number | null;
  tier: MarginTier;
  belowIM: boolean;
  accountDebt: bigint | null;
  unrealizedPnl: bigint | null;
  unrealizedPerVenue: Partial<Record<PortfolioVenue, bigint>>;
  /** Perps funding accrued but not yet settled. Positive = the account receives it. */
  unsettledFunding: bigint | null;
}

export interface ExposureSummary {
  /** Notional at mark. `short` is a magnitude; `net = long − short`. */
  long: bigint;
  short: bigint;
  net: bigint;
  gross: bigint;
  /** The same in hashrate: one contract is 1 PH/s for one day. */
  longHashrate: number;
  shortHashrate: number;
  netHashrate: number;
}

export interface PortfolioRiskSummary {
  /** The index (futures `getMarketPrice`) the figures were computed at. */
  index: bigint;
  liquidationPrice: bigint | null;
  liquidationDirection: LiquidationDirection | null;
  alreadyUnderwater: boolean;
  /** Index move to the liquidation price as a fraction (−0.36 = 36% lower). */
  distanceToLiquidation: number | null;
  exposure: ExposureSummary;
  /** Unrealized PnL change if the index rises 1%, each leg moving with its mark. */
  pnlPerPercent: bigint | null;
  /** Gross notional over equity. */
  leverage: number | null;
}

/** The account repriced at one hashprice index move, every mark moving with it. */
export interface ScenarioRow {
  /** Fractional index move: −0.1 = 10% lower. */
  move: number;
  index: bigint;
  /** Unrealized PnL change from the current index. */
  pnlChange: bigint;
  equity: bigint;
  maintenanceMargin: bigint;
  ratioPercent: number | null;
  tier: MarginTier;
}

/** One resting order, valued at its own price. */
export interface OpenOrder {
  id: string;
  venue: PortfolioVenue;
  instrument: Instrument;
  isBuy: boolean;
  price: bigint;
  /** Still resting, in the venue's units. */
  remaining: bigint;
  /** As placed. */
  original: bigint;
  filled: bigint;
  quantityScale: bigint;
  /** `remaining × price`. */
  notional: bigint;
  /** Unix seconds. */
  createdAt: number;
}

export interface PortfolioOrders {
  orders: OpenOrder[];
  /** Initial margin the resting orders add on top of the positions; `null` until the margin snapshot loads. */
  marginHeld: bigint | null;
}

/** A position that was opened, possibly added to and reduced, and is now flat. */
export interface ClosedPosition {
  id: string;
  venue: PortfolioVenue;
  instrument: Instrument;
  /** From the opening trade; `null` if the indexer has none. */
  isLong: boolean | null;
  /** Largest size the position reached, in the venue's units. */
  size: bigint;
  quantityScale: bigint;
  /** Average entry and exit prices. */
  entryPrice: bigint;
  exitPrice: bigint;
  /** Unix seconds. */
  openedAt: number;
  closedAt: number;
  /** Price PnL, before fees and funding. */
  realizedPnl: bigint;
  /** Trading and liquidation fees. Positive = paid. */
  fees: bigint;
  /** Perps funding settled while it was open. Positive = received. */
  funding: bigint;
  /** `realizedPnl − fees + funding`: what decides a win. */
  net: bigint;
  /** Some of it was closed by liquidation. */
  liquidated: boolean;
  /** A futures position closed by settlement at expiry. */
  settled: boolean;
}

/** Realized PnL over a period and what it is made of. `net = realized − fees + funding`. */
export interface PnlBreakdown {
  /** Price PnL, as both indexers report it. Perps drift is already inside it. */
  realized: bigint;
  /** Trading and liquidation fees paid; a maker rebate counts negative. */
  fees: bigint;
  /** Perps funding settled. Positive = received. */
  funding: bigint;
  net: bigint;
}

/** Cumulative net realized PnL since the period started, at `time` (unix seconds). */
export interface PnlPoint {
  time: number;
  value: bigint;
}

export interface PortfolioPnlWindow {
  period: PortfolioPeriod;
  /** Unix seconds. */
  start: number;
  total: PnlBreakdown;
  perVenue: Partial<Record<PortfolioVenue, PnlBreakdown>>;
  series: PnlPoint[];
}

export type ActivityKind = "opened" | "increased" | "reduced" | "closed" | "liquidated" | "settled";

/** One trade on the account, as the activity list shows it. */
export interface ActivityItem {
  id: string;
  venue: PortfolioVenue;
  instrument: Instrument;
  kind: ActivityKind;
  /** Unix seconds. */
  time: number;
  /** Signed traded quantity in the venue's units. */
  quantity: bigint;
  quantityScale: bigint;
  price: bigint;
  /** Trading plus liquidation fee. Positive = paid. */
  fee: bigint;
  /** Realized PnL net of `fee`. */
  realizedPnl: bigint;
  txHash: string;
}

/**
 * One perps funding settlement. Funding accrues continuously but moves collateral
 * only when the position changes (a trade, liquidation or forced close), so each
 * settlement carries everything accrued since the previous one.
 */
export interface FundingEvent {
  id: string;
  /** Unix seconds. */
  time: number;
  /** Positive = received. */
  amount: bigint;
  txHash: string;
}

/** How far back each venue's indexer reaches. */
export interface PortfolioCoverage {
  /** Unix seconds of each venue's first indexed block. */
  since: Partial<Record<PortfolioVenue, number>>;
}

/** Everything the Overview reads, one section per widget. */
export interface PortfolioOverview {
  account: Loadable<PortfolioAccount>;
  legs: Loadable<PortfolioLeg[]>;
  risk: Loadable<PortfolioRiskSummary>;
  pnl: Loadable<PortfolioPnlWindow>;
  activity: Loadable<ActivityItem[]>;
  /** Every perps funding settlement in the period. */
  funding: Loadable<FundingEvent[]>;
  /** Positions that closed in the period. */
  closed: Loadable<ClosedPosition[]>;
  orders: Loadable<PortfolioOrders>;
  scenarios: Loadable<ScenarioRow[]>;
  coverage: PortfolioCoverage | null;
}
