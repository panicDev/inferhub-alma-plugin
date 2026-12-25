/** Builds the panel payload from InferHub's endpoints, keeping partial failures visible. */

import { fetchCatalog, fetchImageModels, type AlmaModel, type ImageModel } from "../catalog/api.ts";
import {
  formatCount,
  formatIdr,
  formatMillis,
  formatMoney,
  formatRunway,
  formatTokens,
  percent,
} from "../../shared/format.ts";
import {
  averageCachedTokens,
  hitRate,
  loadUsage,
  requestHitRate,
  runwayDays,
  totalRows,
  windowElapsedMs,
  type Range,
  type Usage,
  type UsageRow,
} from "../usage/usage-api.ts";

export type Currency = "usd" | "idr";
export type Row = string[];

/** Pre-formatted catalog cells plus numeric keys so the panel can sort/filter with zero extra requests. */
export type CatalogRow = {
  cells: Row;
  id: string;
  in?: number;
  out?: number;
  context: number;
  reasoning: boolean;
  combo: boolean;
  discount: number;
};

/** One image model row: pre-formatted cells plus the numeric keys and the copyable model id. */
export type ImageRow = {
  cells: Row;
  id: string;
  copyId: string;
  price: number;
  officialPrice: number;
  offers: number;
  discount: number;
};

export type Dashboard = {
  range: Range;
  currency: Currency;
  fetchedAt: number;
  errorLines: string[];
  notes: string[];
  summary: { label: string; value: string; hint?: string }[];
  catalogRows: CatalogRow[];
  imageRows: ImageRow[];
  tables: {
    models: { headers: string[]; rows: Row[] };
    providers: { headers: string[]; rows: Row[] };
    cache: { headers: string[]; rows: Row[] };
    logs: { headers: string[]; rows: Row[] };
  };
};

/** ISO timestamps are unreadable in a half-width card; show a compact local-ish stamp. */
function formatTimestamp(value: string | undefined): string | undefined {
  return value === undefined ? undefined : value.replace("T", " ").replace(/\.\d+Z?$/, "").replace(/Z$/, "");
}

/** Keep the newest failure codes to three so the card hint cannot grow without bound. */
function failureCodeSummary(codes: { code: string; count: number }[]): string {
  const total = codes.reduce((sum, code) => sum + code.count, 0);
  const shown = codes.slice(0, 3).map((code) => `${code.code} ${code.count}`).join(" · ");
  const rest = codes.length > 3 ? ` · +${codes.length - 3} more` : "";
  return `newest ${total}: ${shown}${rest}`;
}

function pctDiff(a: number, b: number): boolean {
  const scale = Math.max(Math.abs(a), Math.abs(b), 1);
  return Math.abs(a - b) / scale > 0.01;
}

function buildCostRows(rows: UsageRow[], money: (micros: number) => string): Row[] {
  return rows.map((row) => [
    row.label,
    money(row.costMicros),
    formatCount(row.requests),
    formatTokens(row.inputTokens),
    formatTokens(row.outputTokens),
    money(row.savedMicros),
  ]);
}

export async function buildDashboard(
  apiKey: string | undefined,
  range: Range,
  currency: Currency,
  catalogOverride?: AlmaModel[],
  imageOverride?: ImageModel[],
  providerKey = "plugin:inferhub-alma:inferhub",
): Promise<Dashboard> {
  const errorLines: string[] = [];
  const notes: string[] = [];
  if (!apiKey) {
    return emptyDashboard(range, currency, ["No InferHub API key yet. Use Settings → Plugins or the Connect button."], []);
  }

  let usage: Usage;
  let catalog: AlmaModel[] = [];
  let imageModels: ImageModel[] = [];
  let catalogError: string | undefined;
  let imageError: string | undefined;
  let combosError: string | undefined;
  try {
    const catalogPromise = catalogOverride
      ? Promise.resolve(catalogOverride)
      : fetchCatalog(apiKey, (message) => {
          combosError = message;
        }).catch((error) => {
          catalogError = error instanceof Error ? error.message : String(error);
          return [];
        });
    const imagePromise = imageOverride
      ? Promise.resolve(imageOverride)
      : fetchImageModels(apiKey).catch((error) => {
          imageError = error instanceof Error ? error.message : String(error);
          return [];
        });
    [usage, catalog, imageModels] = await Promise.all([loadUsage({ apiKey, range }), catalogPromise, imagePromise]);
  } catch (error) {
    return emptyDashboard(range, currency, [error instanceof Error ? error.message : String(error)], []);
  }

  if (!usage.account.ok) errorLines.push(`Account: ${usage.account.error}`);
  if (!usage.breakdown.ok) errorLines.push(`Breakdown: ${usage.breakdown.error}`);
  if (!usage.cache.ok) errorLines.push(`Cache: ${usage.cache.error}`);
  if (!usage.logs.ok) errorLines.push(`Logs: ${usage.logs.error}`);
  if (!usage.rate.ok) errorLines.push(`Top-ups: ${usage.rate.error}`);
  if (catalogError) errorLines.push(`Catalog: ${catalogError}`);
  if (imageError) errorLines.push(`Images: ${imageError}`);
  if (combosError) errorLines.push(`Catalog combos: ${combosError}`);

  const idrPerUsd = usage.rate.ok ? usage.rate.value?.idrPerUsd : undefined;
  const effectiveCurrency: Currency = currency === "idr" && idrPerUsd === undefined ? "usd" : currency;
  if (currency === "idr" && idrPerUsd === undefined && usage.rate.ok) {
    notes.push("Rupiah shown in USD: no paid QRIS top-up yet to infer an exchange rate.");
  }
  const money = (micros: number) => formatMoney(micros, effectiveCurrency, idrPerUsd);
  const account = usage.account.ok ? usage.account.value : undefined;
  const breakdown = usage.breakdown.ok ? usage.breakdown.value : undefined;
  const cache = usage.cache.ok ? usage.cache.value : undefined;
  const logs = usage.logs.ok ? usage.logs.value : undefined;

  const summary: { label: string; value: string; hint?: string }[] = [];
  if (account) {
    summary.push({ label: "Balance", value: money(account.balanceMicros), hint: formatTimestamp(account.balanceUpdatedAt) });
    summary.push({
      label: `Window (${range})`,
      value: money(account.window.spendMicros),
      hint: `${formatCount(account.window.requests)} reqs · ${formatTokens(account.window.totalTokens)} tokens`,
    });
    const days = runwayDays(
      account.balanceMicros,
      account.window.spendMicros,
      windowElapsedMs(account.window, range),
    );
    if (days !== undefined) {
      summary.push({ label: "Runway", value: `${formatRunway(days)} at this rate` });
    }
    summary.push({
      label: "All time",
      value: money(account.allTime.spendMicros),
      hint: `${formatCount(account.allTime.requests)} reqs · ${formatTokens(account.allTime.totalTokens)} tokens`,
    });
    if (account.session) {
      summary.push({ label: "Session", value: money(account.session.spendMicros), hint: `${formatCount(account.session.requests)} reqs` });
    }
    if (account.topModel) {
      summary.push({
        label: "Top model",
        value: account.topModel.model,
        hint: `${money(account.topModel.spendMicros)} · ${formatCount(account.topModel.requests)} reqs`,
      });
    }
  }

  const cacheTotals = cache?.totals;
  const cacheHit = cacheTotals === undefined ? undefined : hitRate(cacheTotals);
  const cacheReqHit = cacheTotals === undefined ? undefined : requestHitRate(cacheTotals);
  if (cacheTotals) {
    summary.push({
      label: "Cache",
      value: `${percent(cacheHit)} of cacheable prompt tokens`,
      hint: `${percent(cacheReqHit)} of cacheable requests · Avg/hit ${formatTokens(averageCachedTokens(cacheTotals))}`,
    });
  }

  const byModelSum = breakdown ? totalRows(breakdown.byModel).costMicros : undefined;
  if (account && byModelSum !== undefined && pctDiff(account.window.spendMicros, byModelSum)) {
    notes.push(
      `Account window ${money(account.window.spendMicros)} and /usage/breakdown ${money(byModelSum)} disagree on ${range}; both totals are shown above.`,
    );
  }
  const saved = breakdown ? totalRows(breakdown.byModel).savedMicros : 0;
  if (saved > 0 && byModelSum !== undefined) {
    summary.push({
      label: "Saved",
      value: money(saved),
      hint: `${percent(saved / (byModelSum + saved))} off without cache`,
    });
  }

  if (logs) {
    const rangeTotal = logs.total ?? account?.window.requests ?? 0;
    const rate = rangeTotal > 0 ? logs.failures.total / rangeTotal : undefined;
    summary.push({
      label: "Failures",
      value: `${percent(rate)} of ${formatCount(rangeTotal)} ${rangeTotal === 1 ? "request" : "requests"}`,
      hint: logs.failures.codes.length ? failureCodeSummary(logs.failures.codes) : undefined,
    });
  }

  const costHeaders = ["Label", "Cost", "Reqs", "In", "Out", "Saved"];
  const models = breakdown ? buildCostRows(breakdown.byModel, money) : [];
  const providers = breakdown ? buildCostRows(breakdown.byProvider, money) : [];

  const cacheRows = (cache?.rows ?? []).map((row) => [
    row.label,
    formatCount(row.requests),
    percent(hitRate(row)),
    percent(requestHitRate(row)),
    formatTokens(row.eligibleCachedTokens),
    formatTokens(row.eligiblePromptTokens),
    formatTokens(averageCachedTokens(row)),
  ]);

  const logRows = (logs?.rows ?? []).map((row) => [
    row.at ? row.at.replace("T", " ").replace(/\.\d+Z$/, "Z") : "-",
    row.ok ? "ok" : `ERR ${row.failure?.code ?? row.httpStatus}`,
    row.model,
    formatTokens(row.promptTokens),
    formatTokens(row.completionTokens),
    money(row.costMicros),
    formatMillis(row.ttftMs),
    formatMillis(row.durationMs),
  ]);

  const showIdr = effectiveCurrency === "idr" && idrPerUsd !== undefined;
  const price = (usd: number | undefined): string => {
    if (usd === undefined) return "-";
    return showIdr ? formatIdr(usd * 1_000_000, idrPerUsd!) : `$${usd}`;
  };
  const catalogRows: CatalogRow[] = catalog.map((model) => ({
    cells: [
      model.id,
      price(model.pricing.input),
      price(model.pricing.output),
      formatTokens(model.contextWindow),
      formatTokens(model.maxOutputTokens),
      model.capabilities.reasoningLevels.join("/") || "-",
    ],
    id: model.id,
    in: model.pricing.input,
    out: model.pricing.output,
    context: model.contextWindow,
    reasoning: model.capabilities.reasoningLevels.length > 0,
    combo: model.id.startsWith("combo/"),
    discount: model.discount ?? 0,
  }));

  // Image prices are USD per image and never follow the USD/IDR toggle.
  const pricePerImage = (usd: number) => `$${usd}`;
  const imageRows: ImageRow[] = [...imageModels]
    .sort((a, b) => a.price - b.price)
    .map((model) => ({
      cells: [
        model.label,
        pricePerImage(model.price),
        model.officialPrice > 0 ? pricePerImage(model.officialPrice) : "-",
        String(model.offers),
        model.discount > 0 ? percent(model.discount) : "-",
      ],
      id: model.id,
      copyId: `${providerKey ?? "plugin:inferhub-alma:inferhub"}:${model.id}`,
      price: model.price,
      officialPrice: model.officialPrice,
      offers: model.offers,
      discount: model.discount,
    }));

  return {
    range,
    currency: effectiveCurrency,
    fetchedAt: usage.fetchedAt,
    errorLines,
    notes,
    summary,
    catalogRows,
    imageRows,
    tables: {
      models: { headers: costHeaders, rows: models },
      providers: { headers: costHeaders, rows: providers },
      cache: {
        headers: ["Label", "Reqs", "Token hit", "Req hit", "Cached", "Eligible", "Avg/hit"],
        rows: cacheRows,
      },
      logs: {
        headers: ["Time", "Status", "Model", "In", "Out", "Cost", "TTFT", "Duration"],
        rows: logRows,
      },
    },
  };
}

export function emptyDashboard(
  range: Range,
  currency: Currency,
  errorLines: string[],
  notes: string[],
): Dashboard {
  return {
    range,
    currency,
    fetchedAt: Date.now(),
    errorLines,
    notes,
    summary: [],
    catalogRows: [],
    imageRows: [],
    tables: {
      models: { headers: ["Label", "Cost", "Reqs", "In", "Out", "Saved"], rows: [] },
      providers: { headers: ["Label", "Cost", "Reqs", "In", "Out", "Saved"], rows: [] },
      cache: { headers: ["Label", "Reqs", "Token hit", "Req hit", "Cached", "Eligible", "Avg/hit"], rows: [] },
      logs: { headers: ["Time", "Status", "Model", "In", "Out", "Cost", "TTFT", "Duration"], rows: [] },
    },
  };
}
