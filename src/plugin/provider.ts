/** Alma provider registration for InferHub (OpenAI-compatible SDK). */

import type { CatalogSync } from "../features/catalog/sync.ts";
import type { Keys } from "./keys.ts";
import type { Disposable, PluginContext, ProviderRegistration } from "./types.ts";
import { ICON } from "../shared/icon.ts";

const IMAGE_ENDPOINT = /\/images\/(generations|edits)(?:\?|$)/;

/**
 * Alma's plugin image path calls getSDKConfig().fetch but never sets an Authorization header.
 * Wrap fetch so image requests carry the key; every other request keeps its own headers.
 */
export function authorizedFetch(apiKey: string, baseFetch?: typeof fetch): typeof fetch {
  return ((input: RequestInfo | URL, init?: RequestInit) => {
    const send = baseFetch ?? globalThis.fetch;
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (!IMAGE_ENDPOINT.test(url)) return send(input, init);
    const headers = new Headers(init?.headers);
    if (!headers.has("authorization")) headers.set("Authorization", `Bearer ${apiKey}`);
    return send(input, { ...init, headers });
  }) as typeof fetch;
}

export function registerProvider(
  context: PluginContext,
  keys: Keys,
  catalog: CatalogSync,
): Disposable {
  const definition: ProviderRegistration = {
    id: "inferhub",
    name: "InferHub",
    icon: ICON,
    authType: "api-key",
    sdkType: "openai-compatible",
    initialize: (providerContext) => {
      keys.setProviderSecrets(providerContext.secrets);
    },
    isAuthenticated: async () => Boolean(await keys.getKey()),
    authenticate: async () => {
      const ok = await keys.promptKey();
      return ok ? { success: true } : { success: false, error: "Sign-in cancelled", cancelled: true };
    },
    logout: async () => {
      await keys.clearKey();
      catalog.clearModels();
    },
    getModels: async () => {
      const cached = catalog.getCachedModels();
      if (cached.length > 0) return cached;
      await catalog.refreshModels();
      return catalog.getCachedModels();
    },
    fetchModels: async () => {
      await catalog.refreshModels();
      return catalog.getCachedModels();
    },
    getSDKConfig: async () => {
      const apiKey = await keys.getKey();
      return {
        apiKey,
        baseURL: "https://api.inferhub.dev/v1",
        useResponsesAPI: false,
        ...(apiKey ? { fetch: authorizedFetch(apiKey) } : {}),
      };
    },
  };
  return context.providers.register(definition);
}
