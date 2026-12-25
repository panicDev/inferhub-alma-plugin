/** Live InferHub model catalog, shaped for Alma's plugin provider API. */

import { INFERENCE_URL, MANAGEMENT_URL } from "../usage/usage-api.ts";

export type CatalogEntry = {
  id?: unknown;
  owned_by?: unknown;
  modality?: unknown;
  output_modality?: unknown;
  input_token_limit?: unknown;
  max_output_tokens?: unknown;
  reasoning_levels?: unknown;
  upstream_label?: unknown;
  pricing?: {
    min_ask_in?: unknown;
    min_ask_out?: unknown;
    official_in?: unknown;
    official_out?: unknown;
    asks_out?: unknown;
  };
};

export type ComboEntry = {
  slug?: unknown;
  name?: unknown;
  members?: { kind?: unknown; model?: unknown; alias?: unknown }[];
};

export type AlmaModel = {
  id: string;
  name: string;
  contextWindow: number;
  maxOutputTokens: number;
  capabilities: { reasoningLevels: string[] };
  pricing: { input?: number; output?: number };
  /** Largest discount vs official price across input/output, as a fraction (0 when none). */
  discount?: number;
};

/** One image-generation model, straight from its /v1/models entry (no alias merging). */
export type ImageModel = {
  id: string;
  label: string;
  provider: string;
  /** Cheapest live ask, USD per image. */
  price: number;
  /** Official list price, USD per image (0 when the entry has none). */
  officialPrice: number;
  offers: number;
  /** 1 - price/officialPrice; 0 when there is no official price. */
  discount: number;
};

const DEFAULT_CONTEXT = 128000;
const DEFAULT_OUTPUT = 16384;
const TIMEOUT_MS = 15000;

/** Raw /v1/models snapshot is shared by the chat catalog and the image list. */
const RAW_MODELS_TTL_MS = 60_000;
let rawModelsCache: { key: string; at: number; entries: CatalogEntry[] } | undefined;
let rawModelsInFlight: { key: string; promise: Promise<CatalogEntry[]> } | undefined;

/** Forget the cached raw /v1/models entries; used by catalog invalidation (e.g. the Refresh command). */
export function clearCatalogEntries(): void {
  rawModelsCache = undefined;
  rawModelsInFlight = undefined;
}

async function fetchRawEntries(apiKey: string): Promise<CatalogEntry[]> {
  const fresh = rawModelsCache !== undefined && rawModelsCache.key === apiKey && Date.now() - rawModelsCache.at < RAW_MODELS_TTL_MS;
  if (fresh) return rawModelsCache!.entries;
  if (rawModelsInFlight?.key === apiKey) return rawModelsInFlight.promise;
  const promise = (async () => {
    const payload = await getJson(`${INFERENCE_URL}/models`, apiKey);
    const data = (payload as { data?: unknown })?.data;
    if (!Array.isArray(data)) throw new Error("/v1/models has no data array");
    const entries = data as CatalogEntry[];
    rawModelsCache = { key: apiKey, at: Date.now(), entries };
    return entries;
  })();
  rawModelsInFlight = { key: apiKey, promise };
  try {
    return await promise;
  } finally {
    if (rawModelsInFlight?.promise === promise) rawModelsInFlight = undefined;
  }
}

function smallest(sources: CatalogEntry[], value: (entry: CatalogEntry) => unknown, fallback: number): number {
  const numbers = sources
    .map(value)
    .filter((entry): entry is number => typeof entry === "number" && Number.isFinite(entry) && entry > 0);
  return numbers.length > 0 ? Math.min(...numbers) : fallback;
}

function commonLevels(sources: CatalogEntry[]): string[] {
  const [first = [], ...rest] = sources.map((entry): string[] =>
    Array.isArray(entry.reasoning_levels)
      ? entry.reasoning_levels.filter((level): level is string => typeof level === "string" && level.length > 0)
      : [],
  );
  return first.filter((level) => rest.every((levels) => levels.includes(level)));
}

function normalizeName(id: string): string {
  return (id.split("/").pop() ?? id).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function groupByName(entries: CatalogEntry[]): Map<string, CatalogEntry[]> {
  const byName = new Map<string, CatalogEntry[]>();
  for (const entry of entries) {
    if (typeof entry.id !== "string" || entry.owned_by === "alias") continue;
    const key = normalizeName(entry.id);
    const list = byName.get(key);
    if (list) list.push(entry);
    else byName.set(key, [entry]);
  }
  return byName;
}

function sourcesFor(entry: CatalogEntry, byName: Map<string, CatalogEntry[]>): CatalogEntry[] {
  const group =
    entry.owned_by === "alias" && typeof entry.id === "string" ? byName.get(normalizeName(entry.id)) : undefined;
  return group?.length ? group : [entry];
}

function numberOrUndefined(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function cheapest(sources: CatalogEntry[], minKey: "min_ask_in" | "min_ask_out", officialKey: "official_in" | "official_out"): number | undefined {
  const values = sources
    .map((source) => numberOrUndefined(source.pricing?.[minKey]) ?? numberOrUndefined(source.pricing?.[officialKey]))
    .filter((value): value is number => value !== undefined);
  return values.length > 0 ? Math.min(...values) : undefined;
}

/** Biggest gap between the cheapest ask and the official price, for either direction. */
function discountOf(sources: CatalogEntry[]): number {
  let best = 0;
  for (const [minKey, officialKey] of [
    ["min_ask_in", "official_in"],
    ["min_ask_out", "official_out"],
  ] as const) {
    const official = smallest(sources, (source) => source.pricing?.[officialKey], 0);
    if (official <= 0) continue;
    const ask = sources
      .map((source) => numberOrUndefined(source.pricing?.[minKey]))
      .filter((value): value is number => value !== undefined);
    if (ask.length === 0) continue;
    best = Math.max(best, Math.max(0, (official - Math.min(...ask)) / official));
  }
  return best;
}

function toAlmaModel(
  id: string,
  sources: CatalogEntry[],
  displayName?: string,
): AlmaModel {
  const label = sources.find((source) => typeof source.upstream_label === "string" && source.upstream_label)
    ?.upstream_label;
  const baseName = displayName ?? (typeof label === "string" ? label : id);
  const pricing = {
    input: cheapest(sources, "min_ask_in", "official_in"),
    output: cheapest(sources, "min_ask_out", "official_out"),
  };
  return {
    id,
    name: baseName,
    contextWindow: smallest(sources, (source) => source.input_token_limit, DEFAULT_CONTEXT),
    maxOutputTokens: smallest(sources, (source) => source.max_output_tokens, DEFAULT_OUTPUT),
    capabilities: { reasoningLevels: commonLevels(sources) },
    pricing,
    discount: discountOf(sources),
  };
}

async function getJson(url: string, apiKey?: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} on ${new URL(url).pathname}`);
  return response.json();
}

async function fetchCombos(apiKey: string): Promise<ComboEntry[]> {
  const payload = await getJson(`${MANAGEMENT_URL}/combos`, apiKey);
  if (!Array.isArray(payload)) throw new Error("/api/combos has no array");
  return payload as ComboEntry[];
}

/** Returns [] when the catalog is unusable; caller keeps its previous cache. */
export async function fetchCatalog(apiKey?: string, onError?: (message: string) => void): Promise<AlmaModel[]> {
  if (!apiKey) return [];
  const entries = await fetchRawEntries(apiKey);
  let combos: ComboEntry[] = [];
  try {
    combos = await fetchCombos(apiKey);
  } catch (error) {
    onError?.(error instanceof Error ? error.message : String(error));
  }
  const byName = groupByName(entries);
  const byId = new Map(
    entries.flatMap((entry) => (typeof entry.id === "string" && entry.id ? [[entry.id, entry] as const] : [])),
  );

  const models: AlmaModel[] = [];
  for (const entry of entries) {
    if (typeof entry.id !== "string" || !entry.id || entry.output_modality === "image") continue;
    models.push(toAlmaModel(entry.id, sourcesFor(entry, byName)));
  }

  for (const combo of combos) {
    if (typeof combo.slug !== "string" || !combo.slug) continue;
    const members = (Array.isArray(combo.members) ? combo.members : []).flatMap((member) => {
      const id = member.kind === "alias" ? member.alias : member.model;
      const entry = typeof id === "string" ? byId.get(id) : undefined;
      return entry ? sourcesFor(entry, byName) : [];
    });
    if (members.length === 0) continue;
    models.push(
      toAlmaModel(
        `combo/${combo.slug}`,
        members,
        typeof combo.name === "string" ? combo.name : undefined,
      ),
    );
  }

  return models;
}

/** Priced image-generation entries from the shared raw /v1/models snapshot. No sorting here; the view sorts cheapest-first. */
export async function fetchImageModels(apiKey?: string): Promise<ImageModel[]> {
  if (!apiKey) return [];
  const entries = await fetchRawEntries(apiKey);
  const models: ImageModel[] = [];
  for (const entry of entries) {
    if (entry.output_modality !== "image" || entry.owned_by === "alias") continue;
    if (typeof entry.id !== "string" || !entry.id) continue;
    const price = numberOrUndefined(entry.pricing?.min_ask_out);
    if (price === undefined || price <= 0) continue;
    const officialPrice = numberOrUndefined(entry.pricing?.official_out) ?? 0;
    models.push({
      id: entry.id,
      label: typeof entry.upstream_label === "string" && entry.upstream_label ? entry.upstream_label : entry.id,
      provider: typeof entry.owned_by === "string" && entry.owned_by ? entry.owned_by : entry.id.split("/")[0],
      price,
      officialPrice,
      offers: Array.isArray(entry.pricing?.asks_out) ? entry.pricing.asks_out.length : 0,
      discount: officialPrice > 0 ? 1 - price / officialPrice : 0,
    });
  }
  return models;
}
