import { describe, expect, test } from "bun:test";
import { clearUsageCache } from "../../../src/features/usage/usage-api.ts";
import { buildDashboard, emptyDashboard } from "../../../src/features/dashboard/view.ts";

const payloads: Record<string, unknown> = {
  "/v1/models": {
    data: [
      {
        id: "test/model",
        pricing: { min_ask_in: 0.0002, min_ask_out: 0.001, official_in: 0.0004, official_out: 0.002 },
        input_token_limit: 272000,
        max_output_tokens: 128000,
        reasoning_levels: ["low", "high"],
      },
    ],
  },
  "/api/combos": [{ slug: "cheap", name: "Combo cheap", members: [{ kind: "model", model: "test/model" }] }],
  "/api/topups": [{ status: "paid", paymentMethod: "qris", amountIdr: 20211000, amountUsdc: 1000, createdAt: "2026-12-25T10:00:00Z" }],
};

function mockFetch() {
  return (async (input: any) => {
    const url = new URL(String(input));
    if (url.pathname === "/api/usage/cache-stats") {
      return new Response(JSON.stringify({
        rows: [{ label: "all", reqs: 3, eligibleCachedTokens: 0, eligiblePromptTokens: 100 }],
        totals: { label: "all", reqs: 3, eligibleCachedTokens: 0, eligiblePromptTokens: 100 },
      }), { status: 200 });
    }
    if (url.pathname === "/api/usage/logs" && url.searchParams.get("status") === "error") {
      return new Response(JSON.stringify({ rows: [], total: 0, rangeTotal: 3 }), { status: 200 });
    }
    const body = payloads[url.pathname] ?? {
      balance: { amount_usdc: "0.80" },
      window: { spend_usdc: "0.00016", requests: 3, total_tokens: 196 },
      rows: [],
      total: 3,
      rangeTotal: 3,
      totals: { reqs: 3, eligibleCachedTokens: 0, eligiblePromptTokens: 100 },
    };
    return new Response(JSON.stringify(body), { status: 200 });
  }) as any;
}

describe("buildDashboard", () => {
  const originalFetch = globalThis.fetch;

  test("uses USD catalog prices and headers by default", async () => {
    clearUsageCache();
    globalThis.fetch = mockFetch();
    const d = await buildDashboard("test-key", "7d", "usd");
    expect(d.currency).toBe("usd");
    expect("catalog" in d.tables).toBe(false);
    expect(d.catalogRows.map((r) => r.cells[0])).toContain("test/model");
    expect(d.catalogRows[0].cells[1]).toBe("$0.0002");
    expect(d.catalogRows[0].discount).toBeGreaterThan(0);
    globalThis.fetch = originalFetch;
  });

  test("converts catalog prices to IDR using the QRIS-implied rate", async () => {
    clearUsageCache();
    globalThis.fetch = mockFetch();
    const d = await buildDashboard("test-key", "7d", "idr");
    expect(d.currency).toBe("idr");
    expect("catalog" in d.tables).toBe(false);
    expect(d.catalogRows[0].cells[1]).toBe("Rp4");
    expect(d.catalogRows[0].cells[2]).toBe("Rp20");
    globalThis.fetch = originalFetch;
  });

  test("renders '-' instead of NaN when cache average is undefined (F-BUG-001 regression)", async () => {
    clearUsageCache();
    globalThis.fetch = mockFetch();
    const d = await buildDashboard("test-key", "7d", "usd");
    const cacheSummary = d.summary.find((s) => s.label === "Cache");
    expect(cacheSummary?.hint).toContain("Avg/hit -");
    expect(cacheSummary?.hint).not.toContain("NaN");
    expect(d.tables.cache.rows[0][6]).toBe("-");
    globalThis.fetch = originalFetch;
  });

  test("returns an empty dashboard with an error line when no API key is set", async () => {
    const d = await buildDashboard(undefined, "7d", "usd");
    expect(d.errorLines[0]).toContain("No InferHub API key");
    expect(d.catalogRows).toHaveLength(0);
  });

  test("keeps a zero log total instead of substituting the account request count (F-BUG-006 regression)", async () => {
    clearUsageCache();
    const fetchZeroLogs = (async (input: any) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/usage/logs") {
        const failed = url.searchParams.get("status") === "error";
        return new Response(JSON.stringify({ rows: [], total: 0, rangeTotal: 0 }), { status: 200 });
      }
      if (url.pathname === "/api/usage/cache-stats") {
        return new Response(JSON.stringify({ rows: [], totals: undefined }), { status: 200 });
      }
      return new Response(JSON.stringify({
        balance: { amount_usdc: "1" },
        window: { spend_usdc: "0", requests: 7 },
      }), { status: 200 });
    }) as any;
    globalThis.fetch = fetchZeroLogs;
    const d = await buildDashboard("test-key", "7d", "usd");
    const failures = d.summary.find((s) => s.label === "Failures");
    expect(failures?.value).toContain("of 0 requests");
    expect(failures?.value).not.toContain("of 7 requests");
    globalThis.fetch = originalFetch;
  });

  test("uses an injected catalog without re-fetching /v1/models", async () => {
    clearUsageCache();
    const urls: string[] = [];
    globalThis.fetch = (async (input: any) => {
      const url = new URL(String(input));
      urls.push(url.toString());
      if (url.pathname === "/api/usage/logs" && url.searchParams.get("status") === "error") {
        return new Response(JSON.stringify({ rows: [], total: 0, rangeTotal: 0 }), { status: 200 });
      }
      if (url.pathname === "/api/usage/cache-stats") {
        return new Response(JSON.stringify({ rows: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({ balance: { amount_usdc: "1" }, window: { spend_usdc: "0" }, rows: [] }), { status: 200 });
    }) as any;
    const override = [{
      id: "injected/model",
      name: "Injected Model",
      contextWindow: 1000,
      maxOutputTokens: 100,
      capabilities: { reasoningLevels: [] },
      pricing: { input: 0.1, output: 0.2 },
    }];
    const d = await buildDashboard("test-key", "7d", "usd", override);
    expect(d.catalogRows[0].id).toBe("injected/model");
    expect(urls.some((url) => url.includes("/v1/models") || url.includes("/api/combos"))).toBe(false);
    globalThis.fetch = originalFetch;
  });

  test("formats a single request without a plural and caps failure codes", async () => {
    clearUsageCache();
    globalThis.fetch = (async (input: any) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/usage/logs" && url.searchParams.get("status") === "error") {
        return new Response(JSON.stringify({
          rows: ["a", "b", "c", "d", "e"].map((code) => ({ status: "error", failure: { code, summary: "" } })),
          total: 1,
          rangeTotal: 1,
        }), { status: 200 });
      }
      if (url.pathname === "/api/usage/logs") {
        return new Response(JSON.stringify({ rows: [], total: 1, rangeTotal: 1 }), { status: 200 });
      }
      if (url.pathname === "/api/usage/cache-stats") {
        return new Response(JSON.stringify({ rows: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({ balance: { amount_usdc: "1" }, window: { spend_usdc: "0", requests: 1 } }), { status: 200 });
    }) as any;
    const d = await buildDashboard("test-key", "7d", "usd");
    const failures = d.summary.find((s) => s.label === "Failures");
    expect(failures?.value).toContain("of 1 request");
    expect(failures?.value).not.toContain("1 requests");
    expect(failures?.hint).toContain("+2 more");
    globalThis.fetch = originalFetch;
  });

  test("compacts the balance timestamp instead of showing raw ISO", async () => {
    clearUsageCache();
    globalThis.fetch = (async (input: any) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/usage/logs" || url.pathname === "/api/usage/cache-stats") {
        return new Response(JSON.stringify({ rows: [], total: 0 }), { status: 200 });
      }
      return new Response(JSON.stringify({
        balance: { amount_usdc: "1", updated_at: "2026-12-25T10:00:00.000Z" },
        window: { spend_usdc: "0" },
      }), { status: 200 });
    }) as any;
    const d = await buildDashboard("test-key", "7d", "usd");
    const balance = d.summary.find((s) => s.label === "Balance");
    expect(balance?.hint).toBe("2026-12-25 10:00:00");
    globalThis.fetch = originalFetch;
  });

  test("emptyDashboard produces empty tables and notes", () => {
    const d = emptyDashboard("today", "idr", ["oops"], ["note"]);
    expect(d.range).toBe("today");
    expect(d.currency).toBe("idr");
    expect(d.errorLines).toEqual(["oops"]);
    expect(d.notes).toEqual(["note"]);
    expect(d.summary).toHaveLength(0);
  });
});
