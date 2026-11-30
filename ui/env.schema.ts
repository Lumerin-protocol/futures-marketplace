import { type Static, type StringOptions, type TUnsafe, Type } from "@sinclair/typebox";

// Eth address field validator
const TypeEthAddress = (opt?: StringOptions) =>
  Type.String({ ...opt, pattern: "^0x[a-fA-F0-9]{40}$" }) as TUnsafe<`0x${string}`>;

// Environment variables schema
export const EnvSchema = Type.Object({
  DEV_SERVER_HTTPS: Type.Boolean({ default: false }),
  REACT_APP_CHAIN_ID: Type.Number(),
  REACT_APP_ETHERSCAN_URL: Type.String({ format: "uri", default: "https://sepolia.basescan.org" }),
  REACT_APP_FUTURES_DOCS_URL: Type.String({
    format: "uri",
    default:
      "https://gitbook.lumerin.io/lumerin-hashpower-marketplace/lumerin-futures/02.contract-specifications",
  }),
  REACT_APP_FUTURES_HIGH_PRICE_PERCENTAGE: Type.Integer({ minimum: 0, maximum: 300, default: 50 }),
  REACT_APP_FUTURES_TOKEN_ADDRESS: TypeEthAddress(),
  REACT_APP_GA_MEASUREMENT_ID: Type.String({ pattern: "^(G-[A-Z0-9]+)?$", default: "" }),
  REACT_APP_GITBOOK_URL: Type.String({ format: "uri" }),
  REACT_APP_MARKET_MAKER_ADDRESS: Type.Optional(TypeEthAddress()),
  REACT_APP_MULTICALL_ADDRESS: Type.Optional(TypeEthAddress()),
  REACT_APP_PAYMENT_SLIPPAGE_PERCENT: Type.Integer({ minimum: 0, maximum: 100, default: 1 }),
  REACT_APP_PERPS_TOKEN_ADDRESS: TypeEthAddress(),
  // Serves the portfolio page from bundled fixtures instead of the chain and
  // indexers, for design review while production has little history. Off by default.
  REACT_APP_PORTFOLIO_MOCK: Type.Boolean({ default: false }),
  REACT_APP_READ_ONLY_ETH_NODE_URL: Type.String({ format: "uri" }),
  REACT_APP_SUBGRAPH_FUTURES_URL: Type.String({ format: "uri" }),
  REACT_APP_SUBGRAPH_ORACLES_URL: Type.String({ format: "uri" }),
  REACT_APP_SUBGRAPH_PERPS_URL: Type.Optional(Type.String({ format: "uri" })),
  REACT_APP_SUBGRAPH_POINTS_URL: Type.Optional(Type.String({ format: "uri" })),
  REACT_APP_URL: Type.String({ format: "uri" }),
  REACT_APP_VERSION: Type.String(),
  REACT_APP_WALLET_CONNECT_ID: Type.String({ minLength: 1 }),
});

// Inferred type of environment variables
export type Env = Static<typeof EnvSchema>;
