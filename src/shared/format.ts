/** Compact number formatting shared by the composer line and the dashboard panel. */

export function formatUsd(micros: number): string {
  const value = micros / 1_000_000;
  if (value === 0) return "$0.00";
  const size = Math.abs(value);
  if (size < 0.001) return `$${value.toFixed(6)}`;
  if (size < 0.01) return `$${value.toFixed(4)}`;
  if (Math.round(size) < 1000) return `$${value.toFixed(2)}`;
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

export function formatIdr(micros: number, idrPerUsd: number): string {
  const value = (micros / 1_000_000) * idrPerUsd;
  if (value === 0) return "Rp0";
  const size = Math.abs(value);
  if (size < 0.01) return "<Rp0,01";
  if (size < 1) return `Rp${size.toFixed(2).replace(".", ",")}`;
  return `Rp${Math.round(size).toLocaleString("id-ID")}`;
}

export function formatMoney(micros: number, currency: "usd" | "idr", idrPerUsd?: number): string {
  return currency === "idr" && idrPerUsd !== undefined ? formatIdr(micros, idrPerUsd) : formatUsd(micros);
}

export function formatRunway(days: number | undefined): string {
  if (days === undefined || !Number.isFinite(days)) return "?";
  if (days < 1) return "<1d";
  if (days < 10) return `~${days.toFixed(1)}d`;
  if (days < 365) return `~${Math.round(days)}d`;
  const years = days / 365;
  return years >= 10 ? ">10y" : `~${years.toFixed(1)}y`;
}

export function formatCount(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

export function formatTokens(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "-";
  if (value < 1_000) return String(Math.round(value));
  if (value < 10_000) return `${(value / 1_000).toFixed(1)}k`;
  if (value < 1_000_000) return `${Math.round(value / 1_000)}k`;
  if (value < 10_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value < 1_000_000_000) return `${Math.round(value / 1_000_000)}M`;
  return `${(value / 1_000_000_000).toFixed(1)}B`;
}

export function formatMillis(value: number | undefined): string {
  if (value === undefined) return "-";
  return value < 1_000 ? `${value}ms` : `${(value / 1_000).toFixed(1)}s`;
}

export function percent(fraction: number | undefined): string {
  if (fraction === undefined) return "-";
  const value = 100 * fraction;
  return value >= 10 ? `${Math.round(value)}%` : `${value.toFixed(1)}%`;
}
