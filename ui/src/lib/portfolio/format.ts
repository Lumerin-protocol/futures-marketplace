import { tokens } from "../../styles/tokens";
import { PAYMENT_TOKEN_SCALE_NUM } from "../units";

const USDC = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Payment-token units as a plain number of USDC. */
export const toUsdc = (value: bigint): number => Number(value) / PAYMENT_TOKEN_SCALE_NUM;

/** `1234567890n` → `"1,234.57"`. */
export const formatUsdc = (value: bigint): string => USDC.format(toUsdc(value));

/** Signed, so a gain and a loss read apart without colour: `"+12.30"`, `"-4.00"`, `"0.00"`. */
export const formatSignedUsdc = (value: bigint): string => {
  const sign = value > 0n ? "+" : value < 0n ? "-" : "";
  return `${sign}${USDC.format(Math.abs(toUsdc(value)))}`;
};

/** A fraction as a signed percentage: `-0.362` → `"-36.2%"`. */
export const formatSignedPercent = (fraction: number, digits = 1): string => {
  const sign = fraction > 0 ? "+" : fraction < 0 ? "-" : "";
  return `${sign}${Math.abs(fraction * 100).toFixed(digits)}%`;
};

/** Unsigned quantity in the venue's units: whole contracts, or up to two decimals on perps. */
export const formatQuantity = (quantity: bigint, scale: bigint): string => {
  const value = Math.abs(Number(quantity) / Number(scale));
  return value.toLocaleString("en-US", { maximumFractionDigits: scale === 1n ? 0 : 2 });
};

/** Hashrate held, in contracts: one contract is 1 PH/s for one day. */
export const formatHashrate = (phDays: number, signed = false): string => {
  const sign = signed && phDays > 0 ? "+" : phDays < 0 ? "-" : "";
  return `${sign}${Math.abs(phDays).toLocaleString("en-US", { maximumFractionDigits: 2 })} PH/s·day`;
};

/** Profit and loss colours; neutral text for zero or a missing figure. */
export const pnlColor = (value: bigint | null): string => {
  if (value === null || value === 0n) return tokens.text.onDark;
  return value > 0n ? tokens.trading.profit : tokens.trading.loss;
};
