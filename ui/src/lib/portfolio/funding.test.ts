import { describe, expect, test } from "vitest";
import { fundingByDay, summarizeFunding } from "./funding";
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

describe("fundingByDay", () => {
  const DAY = 86_400;
  const day1 = 20_000 * DAY;

  test("sums each UTC day, newest first, with a running total that ends at the net", () => {
    const days = fundingByDay([
      event("a", day1 + 10, 1),
      event("b", day1 + DAY - 1, -0.25),
      event("c", day1 + DAY, -2),
      event("d", day1 + 3 * DAY + 5, 0.5),
    ]);
    expect(days.map((row) => row.day)).toEqual([day1 + 3 * DAY, day1 + DAY, day1]);
    expect(days.map((row) => row.count)).toEqual([1, 1, 2]);
    expect(days[2]).toMatchObject({ received: usdc(1), paid: usdc(0.25), net: usdc(0.75), runningTotal: usdc(0.75) });
    expect(days[1].runningTotal).toBe(usdc(-1.25));
    expect(days[0].runningTotal).toBe(summarizeFunding([
      event("a", day1 + 10, 1),
      event("b", day1 + DAY - 1, -0.25),
      event("c", day1 + DAY, -2),
      event("d", day1 + 3 * DAY + 5, 0.5),
    ]).net);
  });

  test("no settlements, no days", () => {
    expect(fundingByDay([])).toEqual([]);
  });
});
