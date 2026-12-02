import { describe, expect, test } from "vitest";
import { formatDuration, formatSignedUsdc, formatSignedUsdcFine } from "./format";

describe("formatSignedUsdcFine", () => {
  test("keeps two decimals from a cent up, like formatSignedUsdc", () => {
    expect(formatSignedUsdcFine(-970_000n)).toBe(formatSignedUsdc(-970_000n));
    expect(formatSignedUsdcFine(1_234_567n)).toBe("+1.23");
  });

  test("shows a fraction of a cent instead of rounding it to zero", () => {
    expect(formatSignedUsdcFine(-123n)).toBe("-0.000123");
    expect(formatSignedUsdcFine(4_560n)).toBe("+0.00456");
    expect(formatSignedUsdcFine(0n)).toBe("0.00");
  });
});

describe("formatDuration", () => {
  test.each([
    [30, "<1m"],
    [45 * 60, "45m"],
    [5 * 3600 + 12 * 60, "5h 12m"],
    [3 * 86_400 + 4 * 3600 + 59, "3d 4h"],
  ])("%i seconds reads %s", (seconds, expected) => {
    expect(formatDuration(seconds)).toBe(expected);
  });
});
