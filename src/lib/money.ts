/** Money helpers. Amounts are integer cents everywhere. */

const fmt = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** 123456 → "$1,234.56"; negative → "-$12.00". */
export function formatCents(cents: number): string {
  return fmt.format(cents / 100);
}

/** For chart axes: "$850", "$1.2K", "-$45K", "$1.3M". */
export function formatShort(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: Math.abs(cents) >= 100_000 ? "compact" : "standard",
    maximumFractionDigits: Math.abs(cents) >= 100_000 ? 1 : 0,
    minimumFractionDigits: 0,
  }).format(cents / 100);
}

/** 123456 → "1234.56", for <input> default values. */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

/**
 * Parses user-typed money: "1,234.56", "$12", "(45.10)", "-3.5".
 * Returns null when the text is not a number.
 */
export function parseCents(input: unknown): number | null {
  if (typeof input === "number") return Number.isFinite(input) ? Math.round(input * 100) : null;
  if (typeof input !== "string") return null;
  let s = input.trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/[$,\s]/g, "");
  if (s.startsWith("-")) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.startsWith("+")) {
    s = s.slice(1);
  }
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  const cents = Number(whole || "0") * 100 + Math.round(Number("0." + (frac || "0")) * 100);
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}
