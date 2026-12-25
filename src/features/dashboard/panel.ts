/** Native side-panel page for the InferHub usage dashboard. */

import { ICON } from "../../shared/icon.ts";
export { ICON };

export const PANEL_HTML = `
<style>
  /* Alma's webview repaints black on flex/grid + pointer events; use block/inline-block only. */
  .ih-root {
    font-family: var(--alma-font-sans, inherit);
    color: var(--alma-foreground);
    padding: 14px 16px 28px;
    pointer-events: none;
    font-variant-numeric: tabular-nums;
  }

  /* ---- header ---- */
  .ih-head { margin-bottom: 14px; }
  .ih-brand { display: inline-block; vertical-align: middle; margin-right: 12px; }
  .ih-brand svg { width: 18px; height: 18px; color: var(--alma-primary); vertical-align: -3px; margin-right: 6px; }
  .ih-wordmark { font-size: 14px; font-weight: 650; letter-spacing: .01em; }
  .ih-kicker { font-size: 11px; color: var(--alma-muted-foreground); margin-left: 6px; }
  .ih-actions { display: inline-block; vertical-align: middle; }

  /* ---- controls ---- */
  .ih-controls { display: inline-block; min-height: 30px; }
  .ih-root button {
    display: inline-block;
    pointer-events: auto;
    background: transparent;
    color: var(--alma-muted-foreground);
    border: 1px solid transparent;
    border-radius: 6px;
    padding: 5px 9px;
    min-height: 28px;
    margin: 0 1px 4px 0;
    font-size: 12px;
    font-family: inherit;
    cursor: pointer;
  }
  .ih-root button:active { border-color: var(--alma-border); background: var(--alma-card); }
  .ih-root button:focus-visible { outline: 2px solid var(--alma-primary); outline-offset: 1px; }
  .ih-root button.active { color: var(--alma-foreground); font-weight: 600; }
  .ih-rangebar { border-bottom: 1px solid var(--alma-border); margin-bottom: 2px; }
  .ih-rangebar button { border-bottom: 2px solid transparent; border-radius: 6px 6px 0 0; }
  .ih-rangebar button.active { border-bottom-color: var(--alma-primary); }
  .ih-action {
    border-color: var(--alma-border) !important;
    background: var(--alma-card) !important;
    color: var(--alma-foreground) !important;
  }
  .ih-action svg { vertical-align: -2px; }
  #connect { width: 30px; padding: 0; text-align: center; }

  /* ---- tabs ---- */
  .ih-tabs { border-bottom: 1px solid var(--alma-border); margin-bottom: 14px; }
  .ih-tabs button { border-radius: 6px 6px 0 0; padding: 7px 10px; }
  .ih-tabs button { border-bottom: 2px solid transparent; }
  .ih-tabs button.active { border-bottom-color: var(--alma-primary); }
  .ih-filterbar { margin-bottom: 10px; }
  .ih-filterbar span { font-size: 10px; text-transform: uppercase; letter-spacing: .07em; color: var(--alma-muted-foreground); margin: 0 4px 0 10px; }
  .ih-filterbar button { font-size: 11px; padding: 4px 8px; }
  .ih-filterbar button.active { background: var(--alma-card); border-color: var(--alma-border); color: var(--alma-foreground); }

  /* ---- metric board ---- */
  .ih-summary { margin: 0 0 6px; }
  .ih-card {
    display: inline-block;
    vertical-align: top;
    box-sizing: border-box;
    width: calc(50% - 4px);
    margin: 0 8px 0 0;
    padding: 12px 0 12px;
    min-height: 72px;
    border-top: 1px solid var(--alma-border);
  }
  .ih-card.featured { width: 100%; margin-right: 0; padding-top: 14px; }
  .ih-card .k { font-size: 10px; text-transform: uppercase; letter-spacing: .08em; color: var(--alma-muted-foreground); }
  .ih-card .v { font-size: 18px; font-weight: 620; margin-top: 4px; min-height: 22px; line-height: 1.25; overflow-wrap: anywhere; }
  .ih-card.featured .v { font-size: 28px; font-weight: 650; letter-spacing: -.01em; }
  .ih-card .h { font-size: 11px; color: var(--alma-muted-foreground); margin-top: 3px; min-height: 14px; overflow-wrap: anywhere; }

  /* ---- messages ---- */
  .ih-note, .ih-err { font-size: 11.5px; padding: 8px 10px; border-radius: 6px; margin: 8px 0; }
  .ih-note { background: var(--alma-card); color: var(--alma-muted-foreground); border: 1px solid var(--alma-border); }
  .ih-err { background: var(--alma-card); color: var(--alma-foreground); border: 1px solid var(--alma-border); }
  .ih-err::before { content: "\\26A0  "; color: var(--alma-destructive); }

  /* ---- tables ---- */
  .ih-table-wrap { overflow-x: auto; border: 1px solid var(--alma-border); border-radius: 6px; }
  .ih-root table { border-collapse: collapse; width: 100%; font-size: 11.5px; }
  .ih-root th, .ih-root td { text-align: left; padding: 7px 10px; border-bottom: 1px solid var(--alma-border); white-space: nowrap; }
  .ih-root th {
    color: var(--alma-muted-foreground);
    font-size: 10px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: .07em;
    background: var(--alma-card);
  }
  .ih-root td.num, .ih-root th.num { text-align: right; }
  .ih-root td:first-child { max-width: 220px; overflow: hidden; text-overflow: ellipsis; }
  .ih-root tr:last-child td { border-bottom: none; }

  /* ---- misc ---- */
  .ih-empty { color: var(--alma-muted-foreground); font-size: 12px; padding: 18px 4px; border-top: 1px solid var(--alma-border); }
  .ih-copy {
    pointer-events: auto;
    background: transparent;
    border: none;
    color: var(--alma-muted-foreground);
    font-size: 11px;
    padding: 2px 4px;
    margin: 0 0 0 2px;
    min-height: 0;
    cursor: pointer;
  }
  .ih-copy:active { color: var(--alma-primary); }

  /* ---- responsive ---- */
  @media (max-width: 560px) {
    .ih-card { width: 100%; margin-right: 0; }
    .ih-head { margin-bottom: 10px; }
    .ih-brand { margin-bottom: 6px; }
    .ih-actions { display: block; }
  }
  @media (max-width: 380px) {
    .ih-root { padding: 12px 12px 24px; }
    .ih-root button { padding: 5px 7px; }
    .ih-tabs button { padding: 6px 7px; font-size: 11px; }
    .ih-card .v { font-size: 17px; }
    .ih-card.featured .v { font-size: 24px; }
  }
</style>

<div class="ih-root">
  <div class="ih-head">
    <div class="ih-brand">
      <span class="ih-wordmark">${ICON}InferHub</span>
      <span class="ih-kicker">usage</span>
    </div>
    <div class="ih-actions">
      <button id="refresh" class="ih-action" title="Reload">Refresh</button>
      <button id="currency" class="ih-action" title="Toggle USD / IDR" aria-label="Toggle currency">USD</button>
      <button id="connect" class="ih-action" title="Set or clear API key" aria-label="Set or clear API key">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="M10.8 12.2 20 3"/><path d="M17 6l3 3"/></svg>
      </button>
    </div>
    <div class="ih-rangebar"><div class="ih-controls" id="ranges"></div></div>
  </div>
  <div class="ih-tabs" id="tabs"></div>
  <div class="ih-filterbar" id="catalogControls" style="display:none"></div>
  <div id="body"></div>
</div>
<script>
  const RANGES = ['today','24h','7d','30d'];
  const TABS = [['summary','Summary'],['models','Models'],['providers','Providers'],['cache','Cache'],['logs','Logs'],['catalog','Catalog'],['images','Images']];
  const CATALOG_SORTS = [['cheapest','Cheapest'],['in','In $'],['out','Out $'],['context','Context'],['name','Name']];
  const CATALOG_FILTERS = [['all','All'],['discounted','Discounted'],['combos','Combos'],['reasoning','Reasoning']];
  let state = { range: '7d', currency: 'usd', tab: 'summary', catalogSort: 'cheapest', catalogFilter: 'all', data: null };
  let catalogMemo = { data: null, sort: '', filter: '', currency: '', limit: 0, html: '' };
  let imageMemo = { data: null, html: '' };
  let catalogLimit = 100;

  window.ihShowAll = total => { catalogLimit = total; render(); };

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function send(msg) { alma.postMessage(msg); }

  window.ihCopy = button => {
    const text = button.dataset.copy || '';
    const mark = () => { const was = button.textContent; button.textContent = '\\u2713'; setTimeout(() => { button.textContent = was; }, 1200); };
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(mark, mark); return; }
    const area = document.createElement('textarea');
    area.value = text;
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); } catch {}
    area.remove();
    mark();
  };

  let controlsBuilt = false;
  const rangeButtons = {};
  const tabButtons = {};
  let catalogSignature = '';

  function buildControls() {
    const ranges = document.getElementById('ranges');
    ranges.replaceChildren(...RANGES.map(r => {
      const b = document.createElement('button');
      b.textContent = r;
      b.onclick = () => { state.range = r; send({ type:'setRange', range:r }); };
      rangeButtons[r] = b;
      return b;
    }));
    const tabs = document.getElementById('tabs');
    tabs.replaceChildren(...TABS.map(([id,label]) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = () => { state.tab = id; send({ type:'setTab', tab:id }); render(); };
      tabButtons[id] = b;
      return b;
    }));
    controlsBuilt = true;
  }

  function renderCatalogControls() {
    const cc = document.getElementById('catalogControls');
    const signature = state.tab + '|' + state.catalogSort + '|' + state.catalogFilter;
    if (state.tab !== 'catalog') { cc.style.display = 'none'; catalogSignature = ''; return; }
    cc.style.display = 'block';
    if (signature === catalogSignature) return;
    catalogSignature = signature;
    cc.replaceChildren();
    for (const [group, opts, current, key] of [
      ['Sort', CATALOG_SORTS, state.catalogSort, 'catalogSort'],
      ['Filter', CATALOG_FILTERS, state.catalogFilter, 'catalogFilter'],
    ]) {
      const label = document.createElement('span');
      label.textContent = group;
      cc.append(label);
      cc.append(...opts.map(([id, text]) => {
        const b = document.createElement('button');
        b.textContent = text;
        b.className = current === id ? 'active' : '';
        b.onclick = () => { state[key] = id; render(); };
        return b;
      }));
    }
  }

  function renderControls() {
    if (!controlsBuilt) buildControls();
    for (const r of RANGES) rangeButtons[r].className = state.range === r ? 'active' : '';
    for (const [id] of TABS) tabButtons[id].className = state.tab === id ? 'active' : '';
    document.getElementById('currency').textContent = state.currency.toUpperCase();
    renderCatalogControls();
  }

  const NUMERIC = /cost|reqs|in\\b|out\\b|saved|context|max|ttft|duration|hit|cached|eligible|avg|token|balance|spend|requests/i;

  function copyButton(text) {
    return ' <button class="ih-copy" title="Copy" aria-label="Copy" data-copy="' + esc(text) + '" onclick="ihCopy(this)">&#10697;</button>';
  }

  function table(t, copyFirst) {
    if (!t || !t.rows.length) return '<div class="ih-empty">No rows for this range. Try Refresh or another window.</div>';
    const numeric = t.headers.map(h => NUMERIC.test(h));
    return '<div class="ih-table-wrap"><table><thead><tr>' +
      t.headers.map((h, i) => '<th class="' + (numeric[i] ? 'num' : '') + '">' + esc(h) + '</th>').join('') +
      '</tr></thead><tbody>' + t.rows.map(row => '<tr>' + row.map((c, i) =>
        '<td class="' + (numeric[i] ? 'num' : '') + '" title="' + esc(c) + '">' + esc(c) +
        (copyFirst && i === 0 ? copyButton(c) : '') + '</td>').join('') + '</tr>').join('') +
      '</tbody></table></div>';
  }

  function catalogTable(d) {
    if (catalogMemo.data === d.catalogRows && catalogMemo.sort === state.catalogSort &&
        catalogMemo.filter === state.catalogFilter && catalogMemo.currency === d.currency &&
        catalogMemo.limit === catalogLimit) {
      return catalogMemo.html;
    }
    const unit = d.currency === 'idr' ? 'Rp' : '$';
    const headers = ['Model', 'In ' + unit + '/1M', 'Out ' + unit + '/1M', 'Context', 'Max out', 'Reasoning'];
    const rows = (d.catalogRows || []).filter(r => {
      if (state.catalogFilter === 'discounted') return r.discount > 0;
      if (state.catalogFilter === 'combos') return r.combo;
      if (state.catalogFilter === 'reasoning') return r.reasoning;
      return true;
    });
    // Cheapest weights input 3x output: prompts dominate a typical chat turn.
    const blended = r => (r.in === undefined ? Infinity : 3 * r.in) + (r.out === undefined ? Infinity : r.out);
    const cmp = {
      cheapest: (a, b) => blended(a) - blended(b) || b.context - a.context,
      in: (a, b) => (a.in ?? Infinity) - (b.in ?? Infinity) || b.context - a.context,
      out: (a, b) => (a.out ?? Infinity) - (b.out ?? Infinity) || b.context - a.context,
      context: (a, b) => b.context - a.context || blended(a) - blended(b),
      name: (a, b) => a.id.localeCompare(b.id),
    }[state.catalogSort];
    rows.sort(cmp);
    const shown = rows.slice(0, catalogLimit);
    const more = rows.length > catalogLimit
      ? '<div class="ih-empty">Showing ' + shown.length + ' of ' + rows.length + ' models. ' +
        '<button onclick="ihShowAll(' + rows.length + ')">Show all</button></div>'
      : '';
    catalogMemo = {
      data: d.catalogRows, sort: state.catalogSort, filter: state.catalogFilter, currency: d.currency, limit: catalogLimit,
      html: table({ headers, rows: shown.map(r => r.cells) }, true) + more,
    };
    return catalogMemo.html;
  }

  function imagesTable(d) {
    if (imageMemo.data === d.imageRows) return imageMemo.html;
    const rows = d.imageRows || [];
    let html;
    if (!rows.length) {
      html = '<div class="ih-empty">No image models in this catalog.</div>';
    } else {
      const headers = ['Model', '$ / image', 'Official', 'Offers', 'Discount'];
      const numeric = [false, true, true, true, true];
      html = '<div class="ih-table-wrap"><table><thead><tr>' + headers.map((h, i) =>
        '<th class="' + (numeric[i] ? 'num' : '') + '">' + esc(h) + '</th>').join('') +
        '</tr></thead><tbody>' + rows.map(r => '<tr>' + r.cells.map((c, i) =>
          '<td class="' + (numeric[i] ? 'num' : '') + '" title="' + esc(c) + '">' + esc(c) +
          (i === 0 ? copyButton(r.copyId) : '') + '</td>').join('') + '</tr>').join('') +
        '</tbody></table></div>';
    }
    imageMemo = { data: d.imageRows, html };
    return html;
  }

  function summaryBoard(items) {
    return '<div class="ih-summary">' + items.map((s, i) =>
      '<div class="ih-card' + (i === 0 ? ' featured' : '') + '">' +
        '<div class="k">' + esc(s.label) + '</div>' +
        '<div class="v">' + esc(s.value) + '</div>' +
        (s.hint ? '<div class="h">' + esc(s.hint) + '</div>' : '') +
      '</div>').join('') + '</div>';
  }

  let lastBody = '';
  function render() {
    renderControls();
    const d = state.data;
    const body = document.getElementById('body');
    if (!d) { if (lastBody !== 'loading') { body.innerHTML = '<div class="ih-empty">Loading…</div>'; lastBody = 'loading'; } return; }
    let html = '';
    for (const e of d.errorLines || []) html += '<div class="ih-err">' + esc(e) + '</div>';
    for (const n of d.notes || []) html += '<div class="ih-note">' + esc(n) + '</div>';
    if (state.tab === 'summary') {
      html += summaryBoard(d.summary || []);
      if (!(d.summary || []).length) html += '<div class="ih-empty">Connect an InferHub API key to see balance and usage.</div>';
    } else if (state.tab === 'catalog') {
      html += catalogTable(d);
    } else if (state.tab === 'images') {
      html += imagesTable(d);
    } else {
      html += table(d.tables && d.tables[state.tab]);
    }
    if (html !== lastBody) { body.innerHTML = html; lastBody = html; }
  }

  document.getElementById('refresh').onclick = () => send({ type:'refresh' });
  document.getElementById('currency').onclick = () => {
    state.currency = state.currency === 'usd' ? 'idr' : 'usd';
    send({ type:'setCurrency', currency: state.currency });
  };
  document.getElementById('connect').onclick = () => send({ type:'manageKey' });
  alma.onMessage(msg => {
    if (!msg) return;
    if (msg.type === 'data') {
      state.data = msg.dashboard;
      state.range = msg.dashboard.range;
      state.currency = msg.dashboard.currency;
      if (typeof msg.tab === 'string') state.tab = msg.tab;
    } else if (msg.type === 'tab' && typeof msg.tab === 'string') {
      state.tab = msg.tab;
    } else if (msg.type === 'error') {
      state.data = { errorLines:[msg.message], notes:[], summary:[], tables:{} };
    }
    render();
  });
  render();
  send({ type:'ready' });
</script>
`;
