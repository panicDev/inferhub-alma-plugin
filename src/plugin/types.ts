/** Minimal structural types for the Alma plugin API surface this plugin uses. */

import type { AlmaModel } from "../features/catalog/api.ts";

export type Disposable = { dispose(): void };

export type SecretStore = {
  get(key: string): Promise<unknown>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
};

export type PanelMessage = {
  type?: string;
  range?: unknown;
  currency?: unknown;
  tab?: unknown;
  message?: string;
};

export type StatusBarItem = Disposable & {
  text: string;
  tooltip: string;
  command: string;
  icon?: string;
  show(): void;
  hide(): void;
};

export type PluginPanel = Disposable & {
  show(): void;
  hide(): void;
  postMessage(message: unknown): void;
  onMessage(handler: (message: PanelMessage) => void | Promise<void>): Disposable;
};

export type QuickPickItem = { label: string; value?: string };

export type PluginUi = {
  createStatusBarItem(options: { id: string; alignment: "left" | "right"; priority?: number }): StatusBarItem;
  createPanel(options: { id: string; title: string; icon?: string; html?: string }): PluginPanel;
  showQuickPick(items: QuickPickItem[], options?: { title?: string }): Promise<QuickPickItem | undefined>;
  showInputBox(options: {
    title?: string;
    prompt?: string;
    placeholder?: string;
    password?: boolean;
  }): Promise<string | undefined>;
  showNotification(message: string, options?: { type?: "info" | "success" | "warning" | "error"; duration?: number }): void;
  showWarning(message: string): void;
};

export type ProviderContext = { secrets: SecretStore };

export type ProviderRegistration = {
  id: string;
  name: string;
  icon?: string;
  authType: "api-key" | "oauth" | "none";
  sdkType?: "openai" | "openai-compatible" | "google" | "anthropic";
  initialize?: (context: ProviderContext) => void;
  isAuthenticated: () => Promise<boolean>;
  authenticate: () => Promise<{ success: boolean; error?: string; cancelled?: boolean }>;
  logout: () => Promise<void>;
  getModels: () => Promise<AlmaModel[]>;
  fetchModels?: () => Promise<AlmaModel[]>;
  getSDKConfig: () => Promise<{ apiKey?: string; baseURL: string; useResponsesAPI: boolean; fetch?: typeof fetch }>;
};

export type PluginContext = {
  id: string;
  logger: { info(message: string): void; warn(message: string): void; error(message: string): void };
  storage: {
    local: { get(key: string): Promise<unknown>; set(key: string, value: unknown): Promise<void> };
    secrets: SecretStore;
  };
  settings: { get(key: string, fallback?: unknown): unknown; onDidChange(callback: () => void): Disposable };
  ui: PluginUi;
  providers: { register(definition: ProviderRegistration): Disposable };
  commands: { register(id: string, definition: { title: string; handler: () => unknown }): Disposable };
};
