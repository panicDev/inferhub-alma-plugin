/** InferHub provider, composer balance line, and usage dashboard panel for Alma. */

import { createCatalogSync, type CatalogSync } from "./features/catalog/sync.ts";
import { registerCommands } from "./plugin/commands.ts";
import { createDashboard, type Dashboard } from "./features/dashboard/controller.ts";
import { RANGES, type Range } from "./features/usage/usage-api.ts";
import type { Currency } from "./features/dashboard/view.ts";
import { createKeys } from "./plugin/keys.ts";
import { registerProvider } from "./plugin/provider.ts";
import { createStatus, type Status } from "./plugin/status-bar.ts";
import type { PluginContext } from "./plugin/types.ts";

export async function activate(context: PluginContext) {
  const state = {
    range: normalizeRange(context.settings.get("range", "7d")),
    currency: "usd" as Currency,
    tab: "summary",
  };

  let catalog: CatalogSync;
  const keys = createKeys(context, () => catalog?.invalidate());
  catalog = createCatalogSync(context, keys);
  const status: Status = createStatus(context, keys, state);
  const dashboard: Dashboard = createDashboard(context, {
    keys,
    catalog,
    state,
    refreshStatus: status.refreshStatus,
    persistRange: (range) => context.storage.local.set("range", range),
    persistCurrency: (currency) => context.storage.local.set("currency", currency),
    persistTab: (tab) => context.storage.local.set("tab", tab),
    onModelsCleared: () => {},
  });
  keys.onSaved(() => {
    void status.refreshStatus();
    void catalog.refreshModels();
  });

  const provider = registerProvider(context, keys, catalog);
  const commands = registerCommands(context, { keys, catalog, status, dashboard });

  const settingsSub = context.settings.onDidChange(() => {
    state.range = normalizeRange(context.settings.get("range", "7d"));
    catalog.invalidate();
    status.startTimer();
    void status.refreshStatus();
  });

  const savedRange = await context.storage.local.get("range");
  if (typeof savedRange === "string" && RANGES.includes(savedRange as Range)) state.range = savedRange as Range;
  const savedCurrency = await context.storage.local.get("currency");
  if (savedCurrency === "idr" || savedCurrency === "usd") state.currency = savedCurrency;
  const savedTab = await context.storage.local.get("tab");
  if (["summary", "models", "providers", "cache", "logs", "catalog"].includes(String(savedTab))) {
    state.tab = String(savedTab);
  }

  status.startTimer();
  void status.refreshStatus();
  void catalog.refreshModels();

  return {
    dispose() {
      status.stopTimer();
      settingsSub.dispose();
      dashboard.dispose();
      status.statusItem.dispose();
      for (const command of commands) command.dispose();
      provider.dispose();
    },
  };
}

function normalizeRange(value: unknown): Range {
  return typeof value === "string" && RANGES.includes(value as Range) ? (value as Range) : "7d";
}
