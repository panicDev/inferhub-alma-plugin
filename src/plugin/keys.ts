/** API key storage: provider secret store first, plugin secrets second, environment last. */

import type { PluginContext, SecretStore } from "./types.ts";

export type Keys = {
  getKey(): Promise<string | undefined>;
  setProviderSecrets(secrets: SecretStore): void;
  setKey(key: string): Promise<void>;
  clearKey(): Promise<void>;
  promptKey(): Promise<boolean>;
  onSaved(callback: () => void): void;
};

export function createKeys(context: PluginContext, onKeyChange: () => void): Keys {
  let providerSecrets: SecretStore | undefined;
  let onSaved: () => void = () => {};

  async function getKey(): Promise<string | undefined> {
    const fromProvider = providerSecrets ? await providerSecrets.get("api_key") : undefined;
    if (typeof fromProvider === "string" && fromProvider.trim()) return fromProvider.trim();
    const fromPlugin = await context.storage.secrets.get("inferhub_api_key");
    if (typeof fromPlugin === "string" && fromPlugin.trim()) return fromPlugin.trim();
    const envKey = process.env.INFERHUB_API_KEY;
    return typeof envKey === "string" && envKey.trim() ? envKey.trim() : undefined;
  }

  async function setKey(key: string): Promise<void> {
    onKeyChange();
    await context.storage.secrets.set("inferhub_api_key", key);
    if (providerSecrets) await providerSecrets.set("api_key", key);
  }

  async function clearKey(): Promise<void> {
    onKeyChange();
    await context.storage.secrets.delete("inferhub_api_key");
    if (providerSecrets) await providerSecrets.delete("api_key");
  }

  async function promptKey(): Promise<boolean> {
    const key = await context.ui.showInputBox({
      title: "InferHub API key",
      prompt: "Paste your InferHub API key (stored encrypted in Alma)",
      placeholder: "ih_...",
      password: true,
    });
    if (key === undefined || !key.trim()) return false;
    await setKey(key.trim());
    context.ui.showNotification("InferHub API key saved.", { type: "success" });
    onSaved();
    return true;
  }

  return {
    getKey,
    setProviderSecrets(secrets) {
      providerSecrets = secrets;
    },
    setKey,
    clearKey,
    promptKey,
    onSaved(callback) {
      onSaved = callback;
    },
  };
}
