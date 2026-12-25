import { describe, expect, test } from "bun:test";
import { fetchCatalog } from "../../../src/features/catalog/api.ts";

const originalFetch = globalThis.fetch;

function mockCatalog() {
  return (async (input: any) => {
    const url = String(input);
    if (url.includes("/api/combos")) {
      return new Response(
        JSON.stringify([{ slug: "fast", name: "Fast Combo", members: [{ kind: "alias", alias: "alpha" }] }]),
        { status: 200 },
      );
    }
    return new Response(
      JSON.stringify({
        data: [
          {
            id: "alpha",
            owned_by: "alias",
            upstream_label: "Alpha Model",
            pricing: { min_ask_in: 0.001, min_ask_out: 0.002, official_in: 0.002, official_out: 0.004 },
            input_token_limit: 200000,
            max_output_tokens: 64000,
            reasoning_levels: ["low", "high"],
          },
          { id: "image-gen", output_modality: "image" },
        ],
      }),
      { status: 200 },
    );
  }) as any;
}

describe("fetchCatalog", () => {
  test("returns [] without an API key", async () => {
    expect(await fetchCatalog()).toEqual([]);
  });

  test("merges combos, appends price tag and filters image models", async () => {
    globalThis.fetch = mockCatalog();
    const models = await fetchCatalog("test-key");
    expect(models.map((m) => m.id)).toEqual(["alpha", "combo/fast"]);
    expect(models[0].name).toBe("Alpha Model");
    expect(models[0].pricing.input).toBe(0.001);
    expect(models[0].discount).toBe(0.5);
    expect(models[1].name).toBe("Fast Combo");
    globalThis.fetch = originalFetch;
  });

  test("reports a combos failure through the callback while keeping base models", async () => {
    globalThis.fetch = (async (input: any) => {
      const url = String(input);
      if (url.includes("/api/combos")) return new Response("nope", { status: 500 });
      return new Response(JSON.stringify({ data: [{ id: "beta", pricing: { min_ask_in: 0.001, min_ask_out: 0.002 } }] }), { status: 200 });
    }) as any;
    const errors: string[] = [];
    const models = await fetchCatalog("test-key", (message) => errors.push(message));
    expect(models.map((m) => m.id)).toEqual(["beta"]);
    expect(errors[0]).toContain("500");
    globalThis.fetch = originalFetch;
  });

  test("throws when /v1/models has no data array", async () => {
    globalThis.fetch = (async () => new Response(JSON.stringify({ error: "bad" }), { status: 200 })) as any;
    await expect(fetchCatalog("test-key")).rejects.toThrow("/v1/models has no data array");
    globalThis.fetch = originalFetch;
  });
});
