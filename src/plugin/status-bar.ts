/** Composer status line: balance, spend and runway for the selected window. */

import { formatMoney, percent } from "../shared/format.ts";
import { getImpliedIdrRate, loadStatus, type Range, type StatusFacts } from "../features/usage/usage-api.ts";
import type { Currency } from "../features/dashboard/view.ts";
import type { Keys } from "./keys.ts";
import type { PluginContext, StatusBarItem } from "./types.ts";
import { ICON } from "../shared/icon.ts";

export type StatusState = { range: Range; currency: Currency };

/** Composer text: balance plus the window's actual spend; projections and rates stay in the tooltip. */
export function statusText(facts: StatusFacts, currency: Currency, idrPerUsd?: number): string {
  const balance = formatMoney(facts.balanceMicros, currency, idrPerUsd);
  const spend = formatMoney(facts.spendMicros, currency, idrPerUsd);
  return `IH ${balance} · ${spend} ${facts.range}`;
}

export type Status = {
  statusItem: StatusBarItem;
  refreshStatus(): Promise<void>;
  startTimer(): void;
  stopTimer(): void;
};

export function createStatus(context: PluginContext, keys: Keys, state: StatusState): Status {
  let lowBreached = false;
  let timer: ReturnType<typeof setInterval> | undefined;

  const statusItem = context.ui.createStatusBarItem({ id: "inferhub", alignment: "right", priority: 10 });
  statusItem.icon = ICON;
  statusItem.command = `${context.id}.openDashboard`;
  statusItem.tooltip = "InferHub account — click for usage dashboard";

  async function refreshStatus(): Promise<void> {
    const show = context.settings.get("showStatusBar", true) !== false;
    if (!show) {
      statusItem.hide();
      return;
    }
    const key = await keys.getKey();
    if (!key) {
      statusItem.text = "InferHub: connect";
      statusItem.tooltip = "Click to set your InferHub API key";
      statusItem.show();
      return;
    }
    try {
      const range = state.range;
      const facts = await loadStatus({ apiKey: key, range });
      const idrPerUsd =
        state.currency === "idr" ? await getImpliedIdrRate({ apiKey: key, range }) : undefined;
      const balance = formatMoney(facts.balanceMicros, state.currency, idrPerUsd);
      const spend = formatMoney(facts.spendMicros, state.currency, idrPerUsd);
      statusItem.text = statusText(facts, state.currency, idrPerUsd);
      statusItem.tooltip =
        `InferHub ${range} · balance ${balance} · spend ${spend} · ` +
        `cache ${percent(facts.cacheHit)} · failures ${percent(facts.failureRate)} · click for dashboard`;
      statusItem.show();

      const thresholdUsd = Number(context.settings.get("lowBalanceUsd", 0) || 0);
      const breached = thresholdUsd > 0 && facts.balanceMicros <= Math.round(thresholdUsd * 1_000_000);
      if (breached && !lowBreached) {
        context.ui.showWarning(`InferHub balance ${balance} is at or below $${thresholdUsd}.`);
      }
      lowBreached = breached;
    } catch (error) {
      statusItem.text = "InferHub: offline";
      statusItem.tooltip = error instanceof Error ? error.message : String(error);
      statusItem.show();
    }
  }

  function startTimer(): void {
    if (timer) clearInterval(timer);
    const minutes = Math.min(120, Math.max(1, Number(context.settings.get("refreshMinutes", 10) || 10)));
    timer = setInterval(() => void refreshStatus(), minutes * 60_000);
  }

  function stopTimer(): void {
    if (timer) clearInterval(timer);
  }

  return { statusItem, refreshStatus, startTimer, stopTimer };
}
