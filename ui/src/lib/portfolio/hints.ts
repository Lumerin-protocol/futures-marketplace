/**
 * Every metric definition on the portfolio page, in one place. Cards, tables and
 * any later export read these, so a figure cannot be explained two ways.
 */
export const PORTFOLIO_HINTS = {
  equity: "Collateral plus unrealized PnL across Futures and Perpetuals.",
  collateral: "USDC held in the collateral vault. Both venues margin against this one balance.",
  unrealized: "Open profit or loss at each position's mark. It becomes realized only when the position closes.",
  realized:
    "Realized over the selected period, net of trading and liquidation fees, with Perpetuals funding included.",
  available: "Withdrawable and usable for new positions. Unrealized gains are not available until realized.",
  marginUsed: "Initial margin for open positions, resting orders, funding owed, and account debt.",
  marginRatio:
    "Maintenance stress ÷ equity, with unrealized losses counted and gains ignored as the margin engine does. Positions are liquidated at 100%.",
  accountDebt:
    "Loss the account could not pay, owed to the insurance fund. Included in margin; later gains repay it before they are credited.",
  unsettledFunding:
    "Perpetuals funding accrued since the position last changed. It reaches the balance with the next trade on that position.",
  cumulativePnl:
    "Realized PnL accumulated since the start of the period, net of fees and with Perpetuals funding, across both venues.",
  liquidationPrice:
    "Hashprice index level at which the account becomes liquidatable. Margin is shared across venues, so there is one level for the whole account, not one per position.",
  pnlPerPercent: "Change in unrealized PnL if the hashprice index moves 1%, each position moving with its own mark.",
  netExposure:
    "Long minus short notional at mark. Every instrument is hashprice, so this is the account's one market exposure. One contract is 1 PH/s for one day.",
  leverage: "Gross notional at mark divided by equity.",
  exposureByInstrument:
    "Notional at mark per position. A date settling after the next halving is marked at about half the index.",
  openPositions: "Every open position across Perpetuals and each Futures expiry, at its mark.",
  recentActivity: "The account's latest trades on both venues. Realized PnL is net of the trade's fees.",
  funding:
    "Every Perpetuals funding payment in the period. Funding accrues continuously and moves to or from the balance when the position changes (a trade, liquidation or forced close), so each row settles everything accrued since the previous one.",
} as const;

export type PortfolioHint = keyof typeof PORTFOLIO_HINTS;
