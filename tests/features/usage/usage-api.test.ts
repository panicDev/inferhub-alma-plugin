import { describe, expect, test } from "bun:test";
import {
  clearUsageCache,
  getImpliedIdrRate,
  loadStatus,
  loadUsage,
  usageCacheKeys,
  parseAccount,
  parseBreakdown,
  parseCache,
  parseLogs,
  parseRate,
  runwayDays,
  windowElapsedMs,
} from "../../../src/features/usage/usage-api.ts";

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe("parsers", () => {
  test("parseAccount reads balance, window, all-time, session and top model", () => {
    const account = parseAccount({
      currency: "USDC",
      balance: { amount_usdc: "0.80", updated_at: "2026-12-25T10:00:00Z" },
      window: { spend_usdc: "0.00016", requests: 3, total_tokens: 196, kind: "day", since: "2026-12-25T00:00:00Z" },
      all_time: { spend_usdc: "18.5", requests: 100 },
      session: { spend_usdc: "0.001", requests: 2 },
      top_model: { model: "gpt-6-luna", requests: 1, tokens: 100, spend_usdc: "0.0001" },
    });
    expect(account.balanceMicros).toBe(800_000);
    expect(account.window.spendMicros).toBe(160);
    expect(account.window.requests).toBe(3);
    expect(account.session?.spendMicros).toBe(1_000);
    expect(account.topModel?.model).toBe("gpt-6-luna");
  });

  test("parseBreakdown and parseCache sort descending", () => {
    const breakdown = parseBreakdown({
      byModel: [
        { label: "cheap", costUsdc: "0.1", reqs: 10 },
        { label: "pricey", costUsdc: "1.0", reqs: 2 },
      ],
      byProvider: [{ providerLabel: "openai", costUsdc: "0.5", reqs: 3 }],
    });
    expect(breakdown.byModel.map((r) => r.label)).toEqual(["pricey", "cheap"]);

    const cache = parseCache({
      rows: [
        { label: "a", reqs: 2, eligibleCachedTokens: 100, eligiblePromptTokens: 200 },
        { label: "b", reqs: 9, eligibleCachedTokens: 50, eligiblePromptTokens: 100 },
      ],
      totals: { label: "all", reqs: 11, eligibleCachedTokens: 150, eligiblePromptTokens: 300 },
    });
    expect(cache.rows.map((r) => r.label)).toEqual(["b", "a"]);
    expect(cache.totals?.eligibleCachedTokens).toBe(150);
  });

  test("parseLogs counts failures over the error page", () => {
    const logs = parseLogs(
      { rows: [{ ts: "2026-12-25T10:00:00Z", status: "ok", model: "m" }], total: 10, rangeTotal: 10 },
      { rows: [{ status: "error", failure: { code: "429", summary: "rate limit" } }], total: 1 },
    );
    expect(logs.rows).toHaveLength(1);
    expect(logs.failures.total).toBe(1);
    expect(logs.failures.codes).toEqual([{ code: "429", count: 1 }]);
  });

  test("parseRate picks the newest paid QRIS top-up with both amounts", () => {
    const rate = parseRate([
      { status: "paid", paymentMethod: "qris", amountIdr: 100000, amountUsdc: 5, createdAt: "2026-12-20T00:00:00Z" },
      { status: "paid", paymentMethod: "qris", amountIdr: 202110, amountUsdc: 10, createdAt: "2026-12-25T00:00:00Z" },
      { status: "pending", paymentMethod: "qris", amountIdr: 999999, amountUsdc: 1, createdAt: "2026-12-26T00:00:00Z" },
    ]);
    expect(rate?.idrPerUsd).toBe(20211);
  });
});

describe("window and runway math", () => {
  test("windowElapsedMs uses response boundaries and falls back on missing ones", () => {
    expect(windowElapsedMs({ since: "2026-12-25T00:00:00Z", until: "2026-12-25T12:00:00Z" }, "today")).toBe(43_200_000);
    expect(windowElapsedMs({}, "7d")).toBe(7 * 86_400_000);
  });

  test("runwayDays handles zero spend and computes positive projection", () => {
    expect(runwayDays(1_000_000, 0, 86_400_000)).toBeUndefined();
    expect(runwayDays(1_000_000, 1_000_000, 86_400_000)).toBe(1);
  });
});

describe("loadStatus / loadUsage with injected fetch", () => {
  const payload = {
    balance: { amount_usdc: "0.80" },
    window: { spend_usdc: "0.00016", requests: 3, since: "2026-12-25T00:00:00Z", until: "2026-12-25T12:00:00Z" },
    rows: [],
    total: 3,
    rangeTotal: 3,
    totals: { reqs: 3, eligibleCachedTokens: 100, eligiblePromptTokens: 200 },
  };
  const urls: string[] = [];
  const send = (async (input: any) => {
    const url = String(input);
    urls.push(url);
    return ok(url.includes("status=error") ? { rows: [], total: 0, rangeTotal: 3 } : payload);
  }) as any;
  const opts = { apiKey: "test-key", range: "7d" as const, send };

  test("loadStatus derives balance, spend, cacheHit and failureRate", async () => {
    clearUsageCache();
    urls.length = 0;
    const facts = await loadStatus(opts);
    expect(facts.balanceMicros).toBe(800_000);
    expect(facts.spendMicros).toBe(160);
    expect(facts.cacheHit).toBe(0.5);
    expect(facts.failureRate).toBe(0);
    expect(urls).toHaveLength(4);
  });

  test("loadUsage shares cached account and cache-stats endpoints with loadStatus", async () => {
    const usage = await loadUsage(opts);
    expect(usage.account.ok).toBe(true);
    expect(usage.breakdown.ok).toBe(true);
    expect(usage.cache.ok).toBe(true);
    expect(usage.logs.ok).toBe(true);
    expect(usage.rate.ok).toBe(true);
    expect(urls).toHaveLength(8);
    expect(urls.length - new Set(urls).size).toBe(0);
  });

  test("endpoint cache keys never contain the raw API key", async () => {
    clearUsageCache();
    await loadStatus(opts);
    const keys = usageCacheKeys();
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.some((key) => key.includes("test-key"))).toBe(false);
  });

  test("getImpliedIdrRate reads the newest paid QRIS rate from cached top-ups", async () => {
    clearUsageCache();
    const topups = (async (input: any) => {
      const url = String(input);
      if (!url.endsWith("/api/topups")) return ok(payload);
      return ok([
        { status: "paid", paymentMethod: "qris", amountIdr: 20211000, amountUsdc: 1000, createdAt: "2026-12-25T10:00:00Z" },
      ]);
    }) as any;
    const rate = await getImpliedIdrRate({ ...opts, send: topups });
    expect(rate).toBe(20211);
  });
});
