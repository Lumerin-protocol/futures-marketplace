import { styled } from "next-yak";
import type { ReactNode } from "react";
import { tokens } from "../../styles/tokens";
import { RefreshableValue } from "../RefreshableValue";
import { Tooltip } from "../Tooltip";

interface MetricProps {
  label: string;
  /** Every portfolio figure is derived, so each one carries its definition. */
  hint?: ReactNode;
  /** The formatted value; `null` while it is unknown. */
  value: ReactNode | null;
  color?: string;
  /** A second line: what the value is made of, or its context. */
  sub?: ReactNode;
  isLoading?: boolean;
  isRefreshing?: boolean;
  /** `lg` for the one figure a row leads with. */
  size?: "md" | "lg";
}

/** Label, value and an optional breakdown line, as the account panel lays out a figure. */
export const Metric = ({
  label,
  hint,
  value,
  color,
  sub,
  isLoading = false,
  isRefreshing = false,
  size = "md",
}: MetricProps) => (
  <Root>
    {hint ? (
      <Tooltip title={hint} arrow placement="top">
        <Label $hinted>{label}</Label>
      </Tooltip>
    ) : (
      <Label>{label}</Label>
    )}
    <Value $size={size}>
      <RefreshableValue
        isInitialLoading={isLoading}
        isRefreshing={isRefreshing}
        style={color ? { color } : undefined}
      >
        {value}
      </RefreshableValue>
    </Value>
    {sub !== undefined && sub !== null && <Sub>{sub}</Sub>}
  </Root>
);

const Root = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 0;
`;

const Label = styled.span<{ $hinted?: boolean }>`
  width: fit-content;
  font-size: 0.65rem;
  font-weight: 500;
  color: ${tokens.text.secondary};
  text-transform: uppercase;
  letter-spacing: 0.03em;
  white-space: nowrap;
  cursor: ${({ $hinted }) => ($hinted ? "help" : "default")};
`;

const Value = styled.span<{ $size: "md" | "lg" }>`
  font-size: ${({ $size }) => ($size === "lg" ? "1.5rem" : "1.1rem")};
  font-weight: 600;
  line-height: 1.2;
  color: ${tokens.text.onDark};
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
`;

// Wraps rather than truncates: sub-lines carry figures, and an ellipsis would hide them.
const Sub = styled.span`
  font-size: 0.7rem;
  color: ${tokens.text.muted};
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
`;
