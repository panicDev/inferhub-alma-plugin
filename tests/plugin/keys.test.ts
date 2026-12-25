import { describe, expect, test } from "bun:test";
import { createKeys } from "../../src/plugin/keys.ts";
import type { PluginContext, PluginUi, SecretStore } from "../../src/plugin/types.ts";

function secretStore(initial: Record<string, string> = {}): SecretStore {
  const values = new Map(Object.entries(initial));
  return {
    get: async (key) => values.get(key),
    set: async (key, value) => {
      values.set(key, value);
    },
    delete: async (key) => {
      values.delete(key);
    },
  };
}

function fakeUi(input?: string): PluginUi {
  return {
    createStatusBarItem: () => ({ text: "", tooltip: "", command: "", show() {}, hide() {}, dispose() {} }),
    createPanel: () => ({
      show() {},
      hide() {},
      postMessage() {},
      onMessage: () => ({ dispose() {} }),
      dispose() {},
    }),
    showQuickPick: async () => undefined,
    showInputBox: async () => input,
    showNotification: () => {},
    showWarning: () => {},
  };
}

function fakeContext(ui: PluginUi = fakeUi()): PluginContext {
  return {
    id: "inferhub-alma",
    logger: { info() {}, warn() {}, error() {} },
    storage: { local: { get: async () => undefined, set: async () => {} }, secrets: secretStore() },
    settings: { get: (_key, fallback) => fallback, onDidChange: () => ({ dispose() {} }) },
    ui,
    providers: { register: () => ({ dispose() {} }) },
    commands: { register: () => ({ dispose() {} }) },
  };
}

describe("createKeys", () => {
  test("stores and clears the plugin secret, notifying on change", async () => {
    const context = fakeContext();
    let changes = 0;
    const keys = createKeys(context, () => changes++);
    await keys.setKey("ih_test");
    expect(await keys.getKey()).toBe("ih_test");
    await keys.clearKey();
    expect(await keys.getKey()).toBeUndefined();
    expect(changes).toBe(2);
  });

  test("prefers the provider secret store over the plugin store", async () => {
    const context = fakeContext();
    const keys = createKeys(context, () => {});
    await keys.setKey("ih_plugin");
    keys.setProviderSecrets(secretStore({ api_key: "ih_provider" }));
    expect(await keys.getKey()).toBe("ih_provider");
  });

  test("promptKey saves a trimmed key and fires the saved callback", async () => {
    const context = fakeContext(fakeUi("  ih_trimmed  "));
    const keys = createKeys(context, () => {});
    let saved = 0;
    keys.onSaved(() => saved++);
    expect(await keys.promptKey()).toBe(true);
    expect(await keys.getKey()).toBe("ih_trimmed");
    expect(saved).toBe(1);
  });

  test("promptKey cancels on an empty answer", async () => {
    const keys = createKeys(fakeContext(fakeUi("")), () => {});
    expect(await keys.promptKey()).toBe(false);
    expect(await keys.getKey()).toBeUndefined();
  });
});
