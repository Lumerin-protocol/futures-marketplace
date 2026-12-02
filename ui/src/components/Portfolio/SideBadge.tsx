import { styled } from "next-yak";
import { tokens } from "../../styles/tokens";

/** Long / Short (or an order's Buy / Sell), in the trading tables' badge style. */
export const SideBadge = ({ isLong, label }: { isLong: boolean; label?: string }) => (
  <Badge $isLong={isLong}>{label ?? (isLong ? "Long" : "Short")}</Badge>
);

const Badge = styled.span<{ $isLong: boolean }>`
  display: inline-block;
  padding: 0.15rem 0.45rem;
  border-radius: ${tokens.radius.sm};
  font-size: 0.7rem;
  font-weight: 600;
  color: ${({ $isLong }) => ($isLong ? tokens.trading.long : tokens.trading.short)};
  background-color: ${({ $isLong }) => ($isLong ? tokens.trading.longRowBg : tokens.trading.shortRowBg)};
`;
