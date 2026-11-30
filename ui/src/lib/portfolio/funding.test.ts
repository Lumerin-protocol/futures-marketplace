import { describe, expect, test } from "vitest";
import { summarizeFunding } from "./funding";
import type { FundingEvent } from "./model";

const usdc = (amount: number) => BigInt(Math.round(amount * 1e6));
const event = (id: string, time: number, amount: number): FundingEvent => ({
  id,
  time,
  amount: usdc(amount),
  txHash: `0x${id}`,
});

describe("summarizeFunding", () => {
  test("lists newest first, with each row's running total counted from the oldest", () => {
    const summary = summarizeFunding([event("b", 200, -1.5), event("c", 300, 0.25), event("a", 100, 2)]);
    expect(summary.rows.map((row) => row.id)).toEqual(["c", "b", "a"]);
    expect(summary.rows.map((row) => row.runningTotal)).toEqual([usdc(0.75), usdc(0.5), usdc(2)]);
  });

  test("splits received from paid, and nets them", () => {
    const summary = summarizeFunding([event("a", 100, 2), event("b", 200, -1.5), event("c", 300, 0.25)]);
    expect(summary.received).toBe(usdc(2.25));
    expect(summary.paid).toBe(usdc(1.5));
    expect(summary.net).toBe(usdc(0.75));
  });

  test("the newest row's running total is the net", () => {
    const summary = summarizeFunding([event("a", 100, -0.4), event("b", 100, 1.1), event("c", 50, -0.2)]);
    expect(summary.rows[0].runningTotal).toBe(summary.net);
  });

  test("settlements in the same second keep a stable order", () => {
    const summary = summarizeFunding([event("b", 100, 1), event("a", 100, -1)]);
    expect(summary.rows.map((row) => row.id)).toEqual(["b", "a"]);
  });

  test("no settlements is all zeros", () => {
    expect(summarizeFunding([])).toEqual({ rows: [], received: 0n, paid: 0n, net: 0n });
  });
});
