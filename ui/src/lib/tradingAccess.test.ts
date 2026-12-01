import { describe, expect, test } from "vitest";
import { TRADING_ACCESS_COOKIE, isTradingAllowed, readCookie } from "./tradingAccess";

describe("readCookie", () => {
  test("reads an exact name and ignores lookalikes", () => {
    expect(readCookie("hpdx_allowed=1", TRADING_ACCESS_COOKIE)).toBe("1");
    expect(readCookie("other=1; hpdx_allowed=0", TRADING_ACCESS_COOKIE)).toBe("0");
    expect(readCookie("hpdx_allowed=1; other=9", TRADING_ACCESS_COOKIE)).toBe("1");
    expect(readCookie("not_hpdx_allowed=1", TRADING_ACCESS_COOKIE)).toBeNull();
    expect(readCookie("hpdx_allowed_extra=1", TRADING_ACCESS_COOKIE)).toBeNull();
    expect(readCookie("", TRADING_ACCESS_COOKIE)).toBeNull();
  });

  test("decodes the value and keeps a broken encoding as-is", () => {
    expect(readCookie("hpdx_allowed=1%30", TRADING_ACCESS_COOKIE)).toBe("10");
    expect(readCookie("hpdx_allowed=%", TRADING_ACCESS_COOKIE)).toBe("%");
  });
});

describe("isTradingAllowed", () => {
  test("only an explicit 0 shows the banner", () => {
    expect(isTradingAllowed("0")).toBe(false);
  });

  test("a missing cookie and any other value keep the banner hidden", () => {
    for (const value of [null, "1", "", "true", "yes", "10", " 1"]) {
      expect(isTradingAllowed(value)).toBe(true);
    }
  });
});
