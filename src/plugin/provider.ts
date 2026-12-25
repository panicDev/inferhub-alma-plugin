/** Alma provider registration for InferHub (OpenAI-compatible SDK). */

import type { CatalogSync } from "../features/catalog/sync.ts";
import type { Keys } from "./keys.ts";
import type { Disposable, PluginContext, ProviderRegistration } from "./types.ts";
import { ICON } from "../shared/icon.ts";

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
    getSDKConfig: async () => ({
      apiKey: await keys.getKey(),
      baseURL: "https://api.inferhub.dev/v1",
      useResponsesAPI: false,
    }),
  };
  return context.providers.register(definition);
}
