/** Dashboard panel: builds payloads and handles messages from the panel page. */

import { RANGES, type Range } from "../usage/usage-api.ts";
import { buildDashboard, type Currency } from "./view.ts";
import type { CatalogSync } from "../catalog/sync.ts";
import type { Keys } from "../../plugin/keys.ts";
import type { PanelMessage, PluginContext, PluginPanel } from "../../plugin/types.ts";
import { ICON, PANEL_HTML } from "./panel.ts";

const TAB_IDS = ["summary", "models", "providers", "cache", "logs", "catalog", "images"];

export type DashboardDeps = {
  keys: Keys;
  catalog: CatalogSync;
  state: { range: Range; currency: Currency; tab: string };
  refreshStatus(): Promise<void>;
  persistRange(range: Range): Promise<void>;
  persistCurrency(currency: Currency): Promise<void>;
  persistTab(tab: string): Promise<void>;
  onModelsCleared(): void;
};

export type Dashboard = {
  panel: PluginPanel;
  pushDashboard(): Promise<void>;
  dispose(): void;
};

export function createDashboard(context: PluginContext, deps: DashboardDeps): Dashboard {
  const panel = context.ui.createPanel({ id: "dashboard", title: "InferHub Usage", icon: ICON, html: PANEL_HTML });

  async function pushDashboard(): Promise<void> {
    const key = await deps.keys.getKey();
    const [catalog, images] = await Promise.all([deps.catalog.loadCatalog(), deps.catalog.loadImageModels()]);
    const dashboard = await buildDashboard(key, deps.state.range, deps.state.currency, catalog, images, `plugin:${context.id}:inferhub`);
    panel.postMessage({ type: "data", dashboard, tab: deps.state.tab });
  }

  const subscription = panel.onMessage(async (message: PanelMessage) => {
    try {
      if (!message || typeof message !== "object") return;
      switch (message.type) {
        case "ready":
        case "refresh":
          await pushDashboard();
          break;
        case "setRange":
          if (typeof message.range === "string" && RANGES.includes(message.range as Range)) {
            deps.state.range = message.range as Range;
            await deps.persistRange(deps.state.range);
            await Promise.all([pushDashboard(), deps.refreshStatus()]);
          }
          break;
        case "setCurrency":
          deps.state.currency = message.currency === "idr" ? "idr" : "usd";
          await deps.persistCurrency(deps.state.currency);
          await pushDashboard();
          break;
        case "setTab":
          if (typeof message.tab === "string" && TAB_IDS.includes(message.tab)) {
            deps.state.tab = message.tab;
            await deps.persistTab(deps.state.tab);
          }
          break;
        case "manageKey": {
          const choice = await context.ui.showQuickPick(
            [
              { label: "Set / replace API key", value: "set" },
              { label: "Clear API key", value: "clear" },
            ],
            { title: "InferHub API key" },
          );
          if (choice?.value === "set") await deps.keys.promptKey();
          else if (choice?.value === "clear") {
            await deps.keys.clearKey();
            deps.catalog.clearModels();
            deps.onModelsCleared();
            context.ui.showNotification("InferHub API key removed.", { type: "info" });
            await Promise.all([pushDashboard(), deps.refreshStatus()]);
          }
          break;
        }
      }
    } catch (error) {
      panel.postMessage({ type: "error", message: error instanceof Error ? error.message : String(error) });
    }
  });

  return {
    panel,
    pushDashboard,
    dispose() {
      subscription.dispose();
      panel.dispose();
    },
  };
}
