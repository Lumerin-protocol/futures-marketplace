import { styled } from "next-yak";
import type { ReactNode } from "react";
import { tokens } from "../../styles/tokens";
import { Tooltip } from "../Tooltip";

interface PortfolioCardProps {
  title: string;
  /** Explains what the card shows; the title becomes its trigger. */
  hint?: ReactNode;
  /** A short figure or label on the right of the title row. */
  trailing?: ReactNode;
  children: ReactNode;
}

/** The portfolio page's panel: the shared card surface, with a titled header. */
export const PortfolioCard = ({ title, hint, trailing, children }: PortfolioCardProps) => (
  <CardSurface>
    <CardHeader>
      {hint ? (
        <Tooltip title={hint} arrow placement="top">
          <CardTitle $hinted>{title}</CardTitle>
        </Tooltip>
      ) : (
        <CardTitle>{title}</CardTitle>
      )}
      {trailing !== undefined && trailing !== null && <Trailing>{trailing}</Trailing>}
    </CardHeader>
    {children}
  </CardSurface>
);

/** Section-level status line inside a card: loading, failed, nothing to show. */
export const CardMessage = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 6rem;
  padding: 1rem 0;
  text-align: center;
  font-size: 0.85rem;
  color: ${tokens.text.muted};
`;

/** The bare surface, for sections that lay out their own header. */
export const CardSurface = styled.section`
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  min-width: 0;
  padding: 1rem 1.25rem;
  color: ${tokens.text.onDark};
  background-color: ${tokens.card.bg};
  border: 1px solid ${tokens.border.default};
  border-radius: ${tokens.radius.md};
`;

const CardHeader = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  min-height: 1.25rem;
`;

const CardTitle = styled.h2<{ $hinted?: boolean }>`
  margin: 0;
  width: fit-content;
  font-size: 0.7rem;
  font-weight: 500;
  color: ${tokens.text.secondary};
  text-transform: uppercase;
  letter-spacing: 0.04em;
  cursor: ${({ $hinted }) => ($hinted ? "help" : "default")};
`;

const Trailing = styled.div`
  font-size: 0.8rem;
  color: ${tokens.text.secondary};
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
`;
