import { describe, expect, test } from "bun:test";
import { authorizedFetch, registerProvider } from "../../src/plugin/provider.ts";
import type { CatalogSync } from "../../src/features/catalog/sync.ts";
import type { Keys } from "../../src/plugin/keys.ts";
import type { PluginContext, ProviderRegistration } from "../../src/plugin/types.ts";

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

function fakeCatalog(): CatalogSync {
  return {
    invalidate: () => {},
    loadCatalog: async () => [],
    loadImageModels: async () => [],
    refreshModels: async () => {},
    getCachedModels: () => [],
    clearModels: () => {},
    enableAllModels: async () => {},
  };
}

function capturedProvider(key?: string): ProviderRegistration {
  let definition: ProviderRegistration | undefined;
  const context = {
    id: "inferhub-alma",
    logger: { info() {}, warn() {}, error() {} },
    storage: { local: { get: async () => undefined, set: async () => {} }, secrets: { get: async () => undefined, set: async () => {}, delete: async () => {} } },
    settings: { get: (_key: string, fallback?: unknown) => fallback, onDidChange: () => ({ dispose() {} }) },
    ui: {},
    providers: {
      register: (value: ProviderRegistration) => {
        definition = value;
        return { dispose() {} };
      },
    },
    commands: { register: () => ({ dispose() {} }) },
  } as unknown as PluginContext;
  registerProvider(context, fakeKeys(key), fakeCatalog());
  return definition!;
}

describe("authorizedFetch", () => {
  test("adds the bearer token to image requests only", async () => {
    const calls: { url: string; headers: Headers }[] = [];
    const base = (async (input: any, init?: RequestInit) => {
      calls.push({ url: String(input), headers: new Headers(init?.headers) });
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    const send = authorizedFetch("ih_test", base);

    await send("https://api.inferhub.dev/v1/images/generations", { method: "POST" });
    await send("https://api.inferhub.dev/v1/images/edits?x=1", { method: "POST" });
    await send("https://api.inferhub.dev/v1/chat/completions", { method: "POST" });

    expect(calls[0].headers.get("Authorization")).toBe("Bearer ih_test");
    expect(calls[1].headers.get("Authorization")).toBe("Bearer ih_test");
    expect(calls[2].headers.get("Authorization")).toBeNull();
  });

  test("keeps an existing authorization header and the request body", async () => {
    let seen: RequestInit | undefined;
    const base = (async (_input: any, init?: RequestInit) => {
      seen = init;
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    const send = authorizedFetch("ih_test", base);

    await send("https://api.inferhub.dev/v1/images/generations", {
      method: "POST",
      headers: { Authorization: "Bearer explicit" },
      body: '{"prompt":"apple"}',
    });

    expect(new Headers(seen?.headers).get("Authorization")).toBe("Bearer explicit");
    expect(seen?.body).toBe('{"prompt":"apple"}');
  });
});

describe("provider getSDKConfig", () => {
  test("returns an auth-injecting fetch when a key is configured", async () => {
    const config = await capturedProvider("ih_test").getSDKConfig();
    expect(config.apiKey).toBe("ih_test");
    expect(typeof config.fetch).toBe("function");

    let authorization: string | null = null;
    const original = globalThis.fetch;
    globalThis.fetch = (async (_input: any, init?: RequestInit) => {
      authorization = new Headers(init?.headers).get("Authorization");
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    await config.fetch!("https://api.inferhub.dev/v1/images/generations", { method: "POST" });
    globalThis.fetch = original;
    expect(authorization).toBe("Bearer ih_test");
  });

  test("omits the wrapper when no key is stored", async () => {
    const config = await capturedProvider(undefined).getSDKConfig();
    expect(config.fetch).toBeUndefined();
  });
});
