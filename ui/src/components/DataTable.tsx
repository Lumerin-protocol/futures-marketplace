import { styled } from "next-yak";
import { tokens } from "../styles/tokens";

/** Horizontal scroll for a table wider than its card. */
export const DataTableScroll = styled.div`
  width: 100%;
  overflow-x: auto;

  &::-webkit-scrollbar {
    height: 4px;
  }

  &::-webkit-scrollbar-track {
    background: ${tokens.overlay.white10};
    border-radius: 2px;
  }

  &::-webkit-scrollbar-thumb {
    background: ${tokens.overlay.white30};
    border-radius: 2px;
  }
`;

/**
 * The trading tables' look as one primitive. Numeric columns take
 * `className="num"` to right-align with tabular figures.
 */
export const DataTable = styled.table`
  width: 100%;
  border-collapse: collapse;

  th {
    text-align: left;
    padding: 0.5rem;
    font-size: 0.7rem;
    font-weight: 600;
    color: ${tokens.text.secondary};
    border-bottom: 1px solid ${tokens.overlay.white10};
    white-space: nowrap;
  }

  td {
    padding: 0.6rem 0.5rem;
    font-size: 0.85rem;
    color: ${tokens.text.onDark};
    border-bottom: 1px solid ${tokens.overlay.white05};
    white-space: nowrap;
  }

  tbody tr:hover {
    background-color: ${tokens.overlay.white02};
  }

  tbody tr:last-child td {
    border-bottom: none;
  }

  .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
`;

/** One line in place of a table with no rows. */
export const DataTableEmpty = styled.div`
  padding: 1.5rem 0;
  text-align: center;
  font-size: 0.85rem;
  color: ${tokens.text.muted};
`;
