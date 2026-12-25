/**
 * Dev-only layout-shift probe for the panel harness: drives headless Chrome over CDP
 * at 390px and 1440px on a throttled connection and prints every shift it observed.
 * No npm dependencies; requires google-chrome on PATH.
 */

import { spawn } from "node:child_process";

const PORT = 9333;
const TARGET = "file:///tmp/panel-preview.html";

const observer = `(() => {
  window.__shifts = [];
  window.__observerInstalled = true;
  const path = (node) => {
    if (!node || !node.tagName) return "?";
    const parts = [node.tagName.toLowerCase()];
    if (node.id) parts.push("#" + node.id);
    if (node.className && typeof node.className === "string") parts.push("." + node.className.trim().split(/\\s+/).slice(0, 2).join("."));
    return parts.join("");
  };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      window.__shifts.push({
        t: Math.round(entry.startTime),
        value: Number(entry.value.toFixed(5)),
        afterInput: entry.hadRecentInput,
        sources: entry.sources.map((source) => ({
          node: path(source.node),
          from: source.previousRect ? Math.round(source.previousRect.y) : null,
          to: source.currentRect ? Math.round(source.currentRect.y) : null,
        })),
      });
    }
  }).observe({ type: "layout-shift", buffered: true });
})();`;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function cdp(ws: WebSocket) {
  let id = 0;
  const pending = new Map<number, (value: any) => void>();
  ws.onmessage = (event) => {
    const message = JSON.parse(String(event.data));
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)!(message.result);
      pending.delete(message.id);
    }
  };
  return (method: string, params: Record<string, unknown> = {}) =>
    new Promise<any>((resolve) => {
      id += 1;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
}

async function main() {
  const chrome = spawn("google-chrome", [
    "--headless=new",
    `--remote-debugging-port=${PORT}`,
    "--user-data-dir=/tmp/alma-layout-shift-profile",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-gpu",
    "about:blank",
  ], { stdio: "ignore" });

  try {
    let version: any;
    for (let attempt = 0; attempt < 40; attempt += 1) {
      try {
        version = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
        break;
      } catch {
        await sleep(250);
      }
    }
    if (!version) throw new Error("chrome did not expose CDP");

    for (const width of [390, 1440]) {
      const target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(TARGET)}`, { method: "PUT" })).json();
      const ws = new WebSocket(target.webSocketDebuggerUrl);
      await new Promise((resolve) => (ws.onopen = resolve));
      const send = await cdp(ws);

      await send("Page.enable");
      await send("Runtime.enable");
      await send("Network.enable");
      await send("Network.setCacheDisabled", { cacheDisabled: true });
      await send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 562.5,
        downloadThroughput: (1.6 * 1024 * 1024 / 8) * 0.9,
        uploadThroughput: (750 * 1024 / 8) * 0.9,
      });
      await send("Emulation.setDeviceMetricsOverride", {
        width,
        height: width === 390 ? 844 : 900,
        deviceScaleFactor: 1,
        mobile: width === 390,
      });
      await send("Page.addScriptToEvaluateOnNewDocument", { source: observer });
      const click = async (selector: string) => {
        const rect = await send("Runtime.evaluate", {
          expression: `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`,
          returnByValue: true,
        });
        const point = rect.result.value;
        if (!point) return;
        await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
        await send("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", clickCount: 1 });
        await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", clickCount: 1 });
      };

      await send("Page.navigate", { url: TARGET });
      await sleep(1500 + 2500);

      // Post-load interactions: the shifts users actually hit.
      await click("#currency");
      await sleep(1200);
      await click("#tabs button:nth-child(6)");
      await sleep(1200);
      await click("#ranges button:nth-child(4)");
      await sleep(1200);

      const result = await send("Runtime.evaluate", {
        expression: "JSON.stringify({ installed: !!window.__observerInstalled, shifts: window.__shifts || [], height: document.body.scrollHeight })",
        returnByValue: true,
      });
      if (process.env.DEBUG_SHIFT) console.log("raw", JSON.stringify(result.result.value).slice(0, 400));
      const parsed = JSON.parse(result.result.value);
      if (!parsed.installed) console.log("OBSERVER NOT INSTALLED", parsed.height);
      const shifts = parsed.shifts;
      const cls = shifts
        .filter((shift: any) => !shift.afterInput)
        .reduce((sum: number, shift: any) => sum + shift.value, 0);
      console.log(`\n=== ${width}px — ${shifts.length} shifts, CLS ${cls.toFixed(4)} ===`);
      for (const shift of shifts) {
        console.log(`t=${shift.t} value=${shift.value} input=${shift.afterInput} ${shift.sources.map((source: any) => `${source.node} ${source.from}->${source.to}`).join(" | ")}`);
      }
      ws.close();
    }
  } finally {
    chrome.kill("SIGKILL");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
