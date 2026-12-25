/** Catalog load cache plus the "enable every model" sync against Alma's local API. */

import { clearCatalogEntries, fetchCatalog, fetchImageModels, type AlmaModel, type ImageModel } from "./api.ts";
import { almaApiBase } from "../../shared/host.ts";
import { clearUsageCache } from "../usage/usage-api.ts";
import type { Keys } from "../../plugin/keys.ts";
import type { PluginContext } from "../../plugin/types.ts";

const CATALOG_TTL_MS = 60_000;

export type CatalogSync = {
  invalidate(): void;
  loadCatalog(force?: boolean): Promise<AlmaModel[]>;
  loadImageModels(force?: boolean): Promise<ImageModel[]>;
  refreshModels(force?: boolean): Promise<void>;
  getCachedModels(): AlmaModel[];
  clearModels(): void;
  enableAllModels(): Promise<void>;
};

export function createCatalogSync(context: PluginContext, keys: Keys): CatalogSync {
  const log = context.logger;
  let cachedModels: AlmaModel[] = [];
  let catalogCache: { key: string; at: number; models: AlmaModel[] } | undefined;
  let catalogInFlight: { key: string; promise: Promise<AlmaModel[]> } | undefined;
  let imageCache: { key: string; at: number; models: ImageModel[] } | undefined;
  let imageInFlight: { key: string; promise: Promise<ImageModel[]> } | undefined;

  function invalidate(): void {
    clearUsageCache();
    clearCatalogEntries();
    catalogCache = undefined;
    catalogInFlight = undefined;
    imageCache = undefined;
    imageInFlight = undefined;
  }

  async function loadCatalog(force = false): Promise<AlmaModel[]> {
    const key = await keys.getKey();
    if (!key) return [];
    const fresh = catalogCache !== undefined && catalogCache.key === key && Date.now() - catalogCache.at < CATALOG_TTL_MS;
    if (!force && fresh) return catalogCache!.models;
    if (!force && catalogInFlight?.key === key) return catalogInFlight.promise;
    const promise = fetchCatalog(key, (message) => log.warn(`InferHub combos refresh failed: ${message}`));
    catalogInFlight = { key, promise };
    try {
      const models = await promise;
      if (models.length > 0) {
        cachedModels = models;
        catalogCache = { key, at: Date.now(), models };
        return models;
      }
      return catalogCache?.models ?? [];
    } catch (error) {
      log.warn(`InferHub catalog refresh failed: ${error instanceof Error ? error.message : String(error)}`);
      return catalogCache?.models ?? [];
    } finally {
      if (catalogInFlight?.promise === promise) catalogInFlight = undefined;
    }
  }

  async function loadImageModels(force = false): Promise<ImageModel[]> {
    const key = await keys.getKey();
    if (!key) return [];
    const fresh = imageCache !== undefined && imageCache.key === key && Date.now() - imageCache.at < CATALOG_TTL_MS;
    if (!force && fresh) return imageCache!.models;
    if (!force && imageInFlight?.key === key) return imageInFlight.promise;
    const promise = fetchImageModels(key);
    imageInFlight = { key, promise };
    try {
      const models = await promise;
      imageCache = { key, at: Date.now(), models };
      return models;
    } catch (error) {
      log.warn(`InferHub image models refresh failed: ${error instanceof Error ? error.message : String(error)}`);
      return imageCache?.models ?? [];
    } finally {
      if (imageInFlight?.promise === promise) imageInFlight = undefined;
    }
  }

  async function enableAllModels(): Promise<void> {
    if (!(await keys.getKey())) {
      context.ui.showNotification("InferHub: set an API key first.", { type: "warning" });
      return;
    }
    await loadCatalog(true);
    if (cachedModels.length === 0) throw new Error("InferHub catalog is empty.");
    const providerId = `plugin:${context.id}:inferhub`;
    const response = await fetch(`${almaApiBase()}/api/providers/${encodeURIComponent(providerId)}/models`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        models: cachedModels.map((model) => ({
          id: model.id,
          name: model.name,
          contextWindow: model.contextWindow,
          maxOutputTokens: model.maxOutputTokens,
          capabilities: model.capabilities,
        })),
      }),
    });
    if (!response.ok) throw new Error(`Enable all models failed: ${response.status} ${response.statusText}`);
    context.ui.showNotification(`InferHub: enabled all ${cachedModels.length} models.`, { type: "success" });
  }

  return {
    invalidate,
    loadCatalog,
    loadImageModels,
    refreshModels: async (force = false) => {
      await loadCatalog(force);
    },
    getCachedModels: () => cachedModels,
    clearModels: () => {
      cachedModels = [];
    },
    enableAllModels,
  };
}
