/** Resolves Alma's local API base for plugin-initiated sync, with explicit port validation. */

const DEFAULT_PORT = 23001;

export function almaApiBase(env: Record<string, string | undefined> = process.env): string {
  const raw = env.ALMA_PORT;
  const port = raw === undefined || raw === "" ? DEFAULT_PORT : Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid ALMA_PORT: ${raw ?? "(empty)"}`);
  }
  return `http://127.0.0.1:${port}`;
}
