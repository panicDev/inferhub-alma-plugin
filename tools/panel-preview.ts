/**
 * Dev-only harness for the dashboard panel: writes /tmp/panel-preview.html with
 * Demo / Worst case / Empty / One / 1,000 rows fixtures behind a toggle.
 * Not shipped with the plugin.
 */

import { writeFileSync } from "node:fs";
import { PANEL_HTML } from "../src/features/dashboard/panel.ts";

const base = {
  range: "7d",
  currency: "usd",
  fetchedAt: Date.now(),
  errorLines: [],
  notes: [],
  summary: [],
  catalogRows: [],
  tables: {
    models: { headers: ["Label", "Cost", "Reqs", "In", "Out", "Saved"], rows: [] },
    providers: { headers: ["Label", "Cost", "Reqs", "In", "Out", "Saved"], rows: [] },
    cache: { headers: ["Label", "Reqs", "Token hit", "Req hit", "Cached", "Eligible", "Avg/hit"], rows: [] },
    logs: { headers: ["Time", "Status", "Model", "In", "Out", "Cost", "TTFT", "Duration"], rows: [] },
  },
};

const demo = {
  ...base,
  summary: [
    { label: "Balance", value: "$0.80", hint: "2026-12-25 10:00" },
    { label: "Window (7d)", value: "$0.00016", hint: "3 reqs · 196 tokens" },
    { label: "Runway", value: "~7.4y at this rate" },
    { label: "Cache", value: "98% of cacheable prompt tokens", hint: "97% of cacheable requests · Avg/hit 1.2k" },
    { label: "Failures", value: "0.0% of 3 requests" },
    { label: "Top model", value: "gpt-6-luna", hint: "$0.0001 · 1 reqs" },
  ],
  catalogRows: [
    {
      cells: ["gpt-6-luna", "$0.0285", "$0.1425", "1.0M", "128k", "low/high"],
      id: "gpt-6-luna",
      in: 0.0285,
      out: 0.1425,
      context: 1_000_000,
      reasoning: true,
      combo: false,
      discount: 0.5,
    },
  ],
  tables: {
    ...base.tables,
    models: { ...base.tables.models, rows: [["gpt-6-luna", "$0.0001", "1", "86", "110", "$0.0002"]] },
    logs: { ...base.tables.logs, rows: [["2026-12-25 10:00", "ok", "gpt-6-luna", "86", "110", "$0.0001", "420ms", "1.2s"]] },
  },
};

const worst = {
  ...demo,
  summary: [
    { label: "Balance", value: "Rp12.345.678", hint: "2026-12-25 10:00:00.000" },
    { label: "Window (30d)", value: "Rp1.234.567.890", hint: "1.284.000 reqs · 12.345.678 tokens" },
    { label: "Runway", value: "~999.9y at this rate" },
    { label: "Cache", value: "99.9% of cacheable prompt tokens", hint: "99.9% of cacheable requests · Avg/hit 1.234.567" },
    { label: "Failures", value: "100% of 1 request", hint: "newest 42: upstream_timeout_budget_exceeded 41 · rate_limit_exceeded_per_minute 1 · +7 more" },
    { label: "Top model", value: "bartholomew.fitzgerald/anthropic-claude-opus-5.5-2026-12-25-preview" },
  ],
  notes: ["Rupiah shown in USD: no paid QRIS top-up yet to infer an exchange rate."],
  errorLines: ["Catalog combos: 500 Internal Server Error on /api/combos"],
  catalogRows: Array.from({ length: 1000 }, (_, index) => ({
    cells: [
      `alibaba/qwen3.8-max-preview-${index}-bartholomew.fitzgerald@northwind-industries-holdings.example.com`,
      "Rp1.234.567",
      "Rp12.345.678",
      "10.0M",
      "262k",
      "low/medium/high/xhigh",
    ],
    id: `model-${index}`,
    in: 1.23,
    out: 12.34,
    context: 10_000_000,
    reasoning: true,
    combo: index % 3 === 0,
    discount: index % 2 === 0 ? 0.75 : 0,
  })),
  tables: {
    ...demo.tables,
    models: {
      ...demo.tables.models,
      rows: [["bartholomew.fitzgerald/anthropic-claude-opus-5.5-2026-12-25-preview", "Rp12.345.678", "1.284.000", "1.234.567", "9.876.543", "Rp1.234.567"]],
    },
    logs: {
      ...demo.tables.logs,
      rows: Array.from({ length: 60 }, (_, index) => [
        "2026-12-25 10:00:00.000",
        `ERR upstream_timeout_budget_exceeded_${index}`,
        "bartholomew.fitzgerald/anthropic-claude-opus-5.5-2026-12-25-preview",
        "1.234.567",
        "9.876.543",
        "Rp1.234.567",
        "12.4s",
        "1,284.5s",
      ]),
    },
  },
};

const empty = { ...base };
const one = { ...demo, catalogRows: demo.catalogRows.slice(0, 1), tables: { ...demo.tables } };

const fixtures = { demo, worst, empty, one, huge: worst };

const page = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>InferHub panel preview</title>
<style>
  body { margin:0; background:#111; color:#ddd; font:13px system-ui; }
  #stage { width: min(420px, 100vw); min-height: 100vh; margin: 0 auto; background:#0f1115; }
  #toggle { position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%);
    display:flex; gap:4px; padding:4px; background:#2a2a2f; border-radius:999px; z-index:10; }
  #toggle button { border:0; background:transparent; color:#ddd; font:12px system-ui; padding:6px 10px; border-radius:999px; cursor:pointer; }
  #toggle button.active { background:#fff; color:#111; }
</style></head>
<body>
<script>
  window.__fixtures = ${JSON.stringify(fixtures)};
  window.__handlers = [];
  window.alma = {
    postMessage(message) {
      const kind = window.__kind || 'demo';
      if (message && message.type === 'ready') setTimeout(() => window.postData(kind), 1200);
      if (message && message.type === 'setRange') setTimeout(() => window.postData(kind), 400);
      if (message && message.type === 'setCurrency') setTimeout(() => window.postData(kind), 400);
      if (message && message.type === 'setTab') { window.__tab = message.tab; }
    },
    onMessage(handler) { window.__handlers.push(handler); return { dispose() {} }; }
  };
  window.postData = kind => {
    const data = window.__fixtures[kind];
    window.__handlers.forEach(handler => handler({ type: 'data', dashboard: data, tab: window.__tab || 'summary' }));
  };
  window.selectFixture = kind => {
    window.__kind = kind;
    document.querySelectorAll('#toggle button').forEach(button => button.classList.toggle('active', button.dataset.kind === kind));
    window.postData(kind);
  };
</script>
<div id="stage">${PANEL_HTML}</div>
<div id="toggle">
  <button data-kind="demo" onclick="selectFixture('demo')">Demo data</button>
  <button data-kind="worst" onclick="selectFixture('worst')">Worst case</button>
  <button data-kind="empty" onclick="selectFixture('empty')">Empty</button>
  <button data-kind="one" onclick="selectFixture('one')">One</button>
  <button data-kind="huge" onclick="selectFixture('huge')">1,000 rows</button>
</div>
</body></html>`;

const target = "/tmp/panel-preview.html";
writeFileSync(target, page);
console.log(`wrote ${target} (${page.length} bytes)`);
