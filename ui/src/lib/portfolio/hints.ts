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
  closedPositions:
    "Positions that went back to flat in the period, on both venues. Net PnL is after trading and liquidation fees, with Perpetuals funding. A position still open is not listed even if part of it was closed; that part already counts in realized PnL.",
  winRate: "Share of closed positions whose net PnL, after fees and funding, is above zero. A break-even position counts against it.",
  profitFactor: "Net gains of the winning positions divided by net losses of the losing ones. Above 1 means the wins outweigh the losses.",
  openOrders:
    "Orders resting on both venues. They hold initial margin until they fill or are cancelled, which is why margin used can exceed what the positions alone need.",
  scenarios:
    "Drag to reprice the whole account at a hashprice index move, with the margin engine's own model and every position moving with its own mark. Resting orders, funding owed and account debt stay as they are now. The bar's colour is the margin status at each move.",
} as const;

export type PortfolioHint = keyof typeof PORTFOLIO_HINTS;
