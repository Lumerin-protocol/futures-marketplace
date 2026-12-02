import { tokens } from "../../styles/tokens";
import { PAYMENT_TOKEN_SCALE_NUM } from "../units";

const USDC = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const USDC_FINE = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 });

/** Payment-token units as a plain number of USDC. */
export const toUsdc = (value: bigint): number => Number(value) / PAYMENT_TOKEN_SCALE_NUM;

/** `1234567890n` → `"1,234.57"`. */
export const formatUsdc = (value: bigint): string => USDC.format(toUsdc(value));

/** Signed, so a gain and a loss read apart without colour: `"+12.30"`, `"-4.00"`, `"0.00"`. */
export const formatSignedUsdc = (value: bigint): string => {
  const sign = value > 0n ? "+" : value < 0n ? "-" : "";
  return `${sign}${USDC.format(Math.abs(toUsdc(value)))}`;
};

/** As `formatSignedUsdc`, with up to six decimals below a cent so a tiny amount does not read as zero. */
export const formatSignedUsdcFine = (value: bigint): string => {
  const sign = value > 0n ? "+" : value < 0n ? "-" : "";
  const magnitude = Math.abs(toUsdc(value));
  return `${sign}${(magnitude < 0.01 ? USDC_FINE : USDC).format(magnitude)}`;
};

/** A holding time: `"45m"`, `"5h 12m"`, `"3d 4h"`; under a minute reads `"<1m"`. */
export const formatDuration = (seconds: number): string => {
  if (seconds < 60) return "<1m";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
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
