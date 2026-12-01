/**
 * Jurisdiction signal for the exchange banner.
 *
 * CloudFront stamps `hpdx_allowed`. The banner is drawn only when that cookie
 * is exactly "0". A missing cookie has no value yet — the WAF may set it on
 * the next response — so it does not show the banner. "1" and any other value
 * hide it too. The UI does not keep a country list.
 *
 * The banner is a notice only. It does not disable trading.
 */

export const TRADING_ACCESS_COOKIE = "hpdx_allowed";

const listeners = new Set<(allowed: boolean) => void>();

export function readCookie(cookieHeader: string, name: string): string | null {
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    if (trimmed.slice(0, eq) !== name) continue;
    const raw = trimmed.slice(eq + 1);
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

/** Banner stays hidden unless the cookie is the explicit restricted value. */
export function isTradingAllowed(cookieValue: string | null): boolean {
  return cookieValue !== "0";
}

export function readTradingAllowed(): boolean {
  if (typeof document === "undefined") return true;
  return isTradingAllowed(readCookie(document.cookie, TRADING_ACCESS_COOKIE));
}

export function subscribeTradingAccess(listener: (allowed: boolean) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Re-read the cookie and tell the banner. Returns whether the banner stays hidden. */
export function publishTradingAccess(): boolean {
  const allowed = readTradingAllowed();
  for (const listener of listeners) listener(allowed);
  return allowed;
}
