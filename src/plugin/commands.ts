/** Command registrations exposed to Alma's command palette. */

import type { CatalogSync } from "../features/catalog/sync.ts";
import type { Dashboard } from "../features/dashboard/controller.ts";
import type { Keys } from "./keys.ts";
import type { Status } from "./status-bar.ts";
import type { Disposable, PluginContext } from "./types.ts";

export function registerCommands(
  context: PluginContext,
  deps: { keys: Keys; catalog: CatalogSync; status: Status; dashboard: Dashboard },
): Disposable[] {
  return [
    context.commands.register("openDashboard", {
      title: "InferHub: Usage Dashboard",
      handler: async () => {
        deps.dashboard.panel.show();
        await deps.dashboard.pushDashboard();
      },
    }),
    context.commands.register("connect", {
      title: "InferHub: Set API Key",
      handler: async () => {
        await deps.keys.promptKey();
      },
    }),
    context.commands.register("refresh", {
      title: "InferHub: Refresh",
      handler: async () => {
        deps.catalog.invalidate();
        await deps.catalog.refreshModels(true);
        await Promise.all([deps.status.refreshStatus(), deps.dashboard.panel.show(), deps.dashboard.pushDashboard()]);
      },
    }),
    context.commands.register("enableAllModels", {
      title: "InferHub: Enable All Models",
      handler: () => deps.catalog.enableAllModels(),
    }),
  ];
}
