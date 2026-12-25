import { beforeEach, describe, expect, test } from "bun:test";
import { clearCatalogEntries, fetchCatalog, fetchImageModels } from "../../../src/features/catalog/api.ts";

const originalFetch = globalThis.fetch;

beforeEach(() => {
  clearCatalogEntries();
});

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

describe("fetchImageModels", () => {
  test("keeps only priced image-output entries, computes fields, and does not sort", async () => {
    globalThis.fetch = (async (input: any) => {
      const url = String(input);
      if (url.includes("/api/combos")) return new Response(JSON.stringify([]), { status: 200 });
      return new Response(
        JSON.stringify({
          data: [
            {
              id: "img/pricey",
              owned_by: "acme",
              output_modality: "image",
              upstream_label: "Pricey Image",
              pricing: { min_ask_out: 0.02, official_out: 0.04, asks_out: [1, 2, 3] },
            },
            {
              id: "img/cheap",
              owned_by: "beta",
              output_modality: "image",
              pricing: { min_ask_out: 0.005, official_out: 0.01, asks_out: [1] },
            },
            { id: "img/free", owned_by: "acme", output_modality: "image", pricing: { min_ask_out: 0, official_out: 0.01, asks_out: [1] } },
            { id: "img/alias", owned_by: "alias", output_modality: "image", pricing: { min_ask_out: 3, official_out: 3, asks_out: [1] } },
            { id: "chat/gpt", owned_by: "acme", pricing: { min_ask_out: 0.001, official_out: 0.002 } },
            { id: "photogen/only", output_modality: "image", pricing: { min_ask_out: 0.1 } },
          ],
        }),
        { status: 200 },
      );
    }) as any;
    const models = await fetchImageModels("test-key");
    // Input order preserved: the cheapest entry is not first, so this is not a sorted view.
    expect(models.map((model) => model.id)).toEqual(["img/pricey", "img/cheap", "photogen/only"]);
    expect(models[0]).toEqual({
      id: "img/pricey",
      label: "Pricey Image",
      provider: "acme",
      price: 0.02,
      officialPrice: 0.04,
      offers: 3,
      discount: 0.5,
    });
    expect(models[1]).toEqual({
      id: "img/cheap",
      label: "img/cheap",
      provider: "beta",
      price: 0.005,
      officialPrice: 0.01,
      offers: 1,
      discount: 0.5,
    });
    // No official price: fallback 0, no discount, provider derived from the id.
    expect(models[2]).toEqual({
      id: "photogen/only",
      label: "photogen/only",
      provider: "photogen",
      price: 0.1,
      officialPrice: 0,
      offers: 0,
      discount: 0,
    });
    globalThis.fetch = originalFetch;
  });

  test("shares one raw /v1/models fetch with fetchCatalog", async () => {
    let modelHits = 0;
    let combohits = 0;
    globalThis.fetch = (async (input: any) => {
      const url = String(input);
      if (url.includes("/api/combos")) {
        combohits += 1;
        return new Response(JSON.stringify([]), { status: 200 });
      }
      modelHits += 1;
      return new Response(
        JSON.stringify({
          data: [
            { id: "img/x", owned_by: "acme", output_modality: "image", pricing: { min_ask_out: 0.01, official_out: 0.02, asks_out: [1] } },
            { id: "chat/y", owned_by: "acme", pricing: { min_ask_out: 0.001, official_out: 0.002 } },
          ],
        }),
        { status: 200 },
      );
    }) as any;
    const [images, catalog] = await Promise.all([fetchImageModels("test-key"), fetchCatalog("test-key")]);
    expect(images.map((model) => model.id)).toEqual(["img/x"]);
    expect(catalog.map((model) => model.id)).toEqual(["chat/y"]);
    expect(modelHits).toBe(1);
    expect(combohits).toBe(1);
    globalThis.fetch = originalFetch;
  });
});
