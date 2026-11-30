import { styled } from "next-yak";
import { getTxUrl } from "../../lib/indexer";
import { tokens } from "../../styles/tokens";

/** A transaction on the block explorer, shortened to its ends. */
export const TxHashLink = ({ hash }: { hash: string }) => (
  <Anchor href={getTxUrl(hash as `0x${string}`)} target="_blank" rel="noopener noreferrer">
    {hash.slice(0, 6)}…{hash.slice(-4)}
  </Anchor>
);

const Anchor = styled.a`
  color: ${tokens.trading.info};
  text-decoration: none;
  font-family: "JetBrains Mono", monospace;
  font-size: 0.75rem;

  &:hover {
    text-decoration: underline;
  }
`;
