import { beforeEach, describe, expect, test } from "bun:test";
import { createCatalogSync } from "../../../src/features/catalog/sync.ts";
import { clearCatalogEntries } from "../../../src/features/catalog/api.ts";
import { clearUsageCache } from "../../../src/features/usage/usage-api.ts";
import type { Keys } from "../../../src/plugin/keys.ts";
import type { PluginContext, PluginUi, SecretStore } from "../../../src/plugin/types.ts";

const originalFetch = globalThis.fetch;

beforeEach(() => {
  clearCatalogEntries();
});

function fakeUi(): PluginUi & { notifications: { message: string; type?: string }[] } {
  const notifications: { message: string; type?: string }[] = [];
  return {
    notifications,
    createStatusBarItem: () => ({ text: "", tooltip: "", command: "", show() {}, hide() {}, dispose() {} }),
    createPanel: () => ({ show() {}, hide() {}, postMessage() {}, onMessage: () => ({ dispose() {} }), dispose() {} }),
    showQuickPick: async () => undefined,
    showInputBox: async () => undefined,
    showNotification: (message, options) => {
      notifications.push({ message, type: options?.type });
    },
    showWarning: () => {},
  };
}

function fakeContext(ui: PluginUi): PluginContext {
  const secrets: SecretStore = {
    get: async () => undefined,
    set: async () => {},
    delete: async () => {},
  };
  return {
    id: "inferhub-alma",
    logger: { info() {}, warn() {}, error() {} },
    storage: { local: { get: async () => undefined, set: async () => {} }, secrets },
    settings: { get: (_key, fallback) => fallback, onDidChange: () => ({ dispose() {} }) },
    ui,
    providers: { register: () => ({ dispose() {} }) },
    commands: { register: () => ({ dispose() {} }) },
  };
}

function fakeKeys(key?: string): Keys {
  return {
    getKey: async () => key,
    setProviderSecrets: () => {},
    setKey: async () => {},
    clearKey: async () => {},
    promptKey: async () => true,
    onSaved: () => {},
  };
}

function catalogFetch(counter: { models: number; combos: number }) {
  return (async (input: any) => {
    const url = String(input);
    if (url.includes("/api/combos")) {
      counter.combos += 1;
      return new Response(JSON.stringify([]), { status: 200 });
    }
    counter.models += 1;
    return new Response(
      JSON.stringify({ data: [{ id: "alpha", pricing: { min_ask_in: 0.001, min_ask_out: 0.002 } }] }),
      { status: 200 },
    );
  }) as any;
}

describe("createCatalogSync", () => {
  test("loads the catalog once and serves it from cache afterwards", async () => {
    clearUsageCache();
    const counter = { models: 0, combos: 0 };
    globalThis.fetch = catalogFetch(counter);
    const catalog = createCatalogSync(fakeContext(fakeUi()), fakeKeys("ih_test"));
    const first = await catalog.loadCatalog();
    const second = await catalog.loadCatalog();
    expect(first.map((model) => model.id)).toEqual(["alpha"]);
    expect(second).toBe(first);
    expect(counter.models).toBe(1);
    expect(counter.combos).toBe(1);
    globalThis.fetch = originalFetch;
  });

  test("enableAllModels puts the full catalog into Alma's provider settings", async () => {
    clearUsageCache();
    const counter = { models: 0, combos: 0 };
    const requests: { url: string; body?: string }[] = [];
    globalThis.fetch = (async (input: any, init?: any) => {
      if (String(input).includes("/api/providers/")) {
        requests.push({ url: String(input), body: init?.body });
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return catalogFetch(counter)(input);
    }) as any;
    const ui = fakeUi();
    const catalog = createCatalogSync(fakeContext(ui), fakeKeys("ih_test"));
    await catalog.enableAllModels();
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toContain("/api/providers/plugin%3Ainferhub-alma%3Ainferhub/models");
    expect(requests[0].body).toContain("alpha");
    expect(ui.notifications.at(-1)?.message).toContain("enabled all 1 models");
    globalThis.fetch = originalFetch;
  });

  test("enableAllModels warns instead of syncing without a key", async () => {
    const ui = fakeUi();
    const catalog = createCatalogSync(fakeContext(ui), fakeKeys(undefined));
    let fetched = 0;
    globalThis.fetch = (async () => {
      fetched += 1;
      return new Response("{}", { status: 200 });
    }) as any;
    await catalog.enableAllModels();
    expect(fetched).toBe(0);
    expect(ui.notifications[0]).toEqual({ message: "InferHub: set an API key first.", type: "warning" });
    globalThis.fetch = originalFetch;
  });

  test("clearModels empties the cached model list", async () => {
    clearUsageCache();
    const counter = { models: 0, combos: 0 };
    globalThis.fetch = catalogFetch(counter);
    const catalog = createCatalogSync(fakeContext(fakeUi()), fakeKeys("ih_test"));
    await catalog.refreshModels();
    expect(catalog.getCachedModels()).toHaveLength(1);
    catalog.clearModels();
    expect(catalog.getCachedModels()).toHaveLength(0);
    globalThis.fetch = originalFetch;
  });

  function imageFetch(counter: { models: number; combos: number }) {
    return (async (input: any) => {
      const url = String(input);
      if (url.includes("/api/combos")) {
        counter.combos += 1;
        return new Response(JSON.stringify([]), { status: 200 });
      }
      counter.models += 1;
      return new Response(
        JSON.stringify({
          data: [
            { id: "img/one", owned_by: "acme", output_modality: "image", pricing: { min_ask_out: 0.01, official_out: 0.02, asks_out: [1] } },
          ],
        }),
        { status: 200 },
      );
    }) as any;
  }

  test("loadImageModels serves the same list from cache on repeat loads", async () => {
    clearUsageCache();
    const counter = { models: 0, combos: 0 };
    globalThis.fetch = imageFetch(counter);
    const catalog = createCatalogSync(fakeContext(fakeUi()), fakeKeys("ih_test"));
    const first = await catalog.loadImageModels();
    const second = await catalog.loadImageModels();
    expect(first.map((model) => model.id)).toEqual(["img/one"]);
    expect(second).toBe(first);
    expect(counter.models).toBe(1);
    globalThis.fetch = originalFetch;
  });

  test("invalidate() clears the raw entries and the image-model cache", async () => {
    clearUsageCache();
    const counter = { models: 0, combos: 0 };
    globalThis.fetch = imageFetch(counter);
    const catalog = createCatalogSync(fakeContext(fakeUi()), fakeKeys("ih_test"));
    await catalog.loadImageModels();
    expect(counter.models).toBe(1);
    catalog.invalidate();
    // The shared raw snapshot was dropped too, so loadCatalog re-fetches /v1/models.
    await catalog.loadCatalog();
    expect(counter.models).toBe(2);
    // loadImageModels re-fetched its own (image-specific) cache but shares the fresh raw snapshot.
    await catalog.loadImageModels();
    expect(counter.models).toBe(2);
    expect(counter.combos).toBe(1);
    globalThis.fetch = originalFetch;
  });
});
