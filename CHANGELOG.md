# Changelog

All notable changes to this project are documented here. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] — 2026-12-25

### Added

- **Images tab** in the dashboard: lists InferHub image-generation models cheapest-first with the per-image ask price, official price, number of provider offers, and discount. One click copies the fully-qualified model id (`plugin:inferhub-alma:inferhub:<model>`) for use with Alma image generation.
- The chat catalog and the image list now share one cached `/v1/models` snapshot, so the new tab adds no extra network requests; catalog invalidation (Refresh, key change) clears both.

### Changed

- README refreshed to match the current panel (no sticky headers, copy lives on catalog/image rows) and the simplified status line.

## [1.0.1] — 2026-12-25

### Fixed

- Image generation through the plugin provider no longer fails with `401 missing or malformed authorization`. Alma's plugin image path calls `getSDKConfig().fetch` without an `Authorization` header, so the plugin now wraps that fetch and adds `Bearer <api key>` to `/images/generations` and `/images/edits` requests only. Chat requests are untouched. Verified end to end: a nonexistent model now returns InferHub's `404 unknown model` instead of `401 unauthorized`. Closes [#1](https://github.com/panicDev/inferhub-alma-plugin/issues/1).

## [1.0.0] — 2026-12-25

First public release.

### Added

- InferHub model provider for Alma (`openai-compatible`, `https://api.inferhub.dev/v1`), with the official InferHub icon.
- Live catalog from `/v1/models` and `/api/combos`: alias/combo merging, cheapest ask pricing, discount vs official price, shared reasoning levels.
- `InferHub: Enable All Models` command that syncs the full catalog into Alma's model picker, plus one-time activation of all chat models.
- Usage dashboard panel with Summary, Models, Providers, Cache, Logs, and Catalog tabs.
- Catalog sorting (`Cheapest`, `In $`, `Out $`, `Context`, `Name`) and filtering (`All`, `Discounted`, `Combos`, `Reasoning`), computed locally with no extra requests.
- USD/IDR display using the QRIS-implied exchange rate; catalog prices switch between `In $/1M` and `In Rp/1M`.
- Composer status line with balance and window spend; full details (spend, cache hit, failure rate) in the tooltip.
- Low-balance warning threshold, configurable refresh interval, persisted range/currency/active tab.
- Copy-to-clipboard for catalog model IDs, sticky table headers, and a 100-row catalog cap with “Show all”.
- Responsive panel layout for narrow side docks (full-width metrics below 560px).
- Zero runtime dependencies; 60-second endpoint and catalog caches shared between the status line and dashboard.

### Security

- API key stored in Alma's encrypted plugin secret store; endpoint cache keys are hashed so the raw key is never held in a long-lived map key.
- Localhost sync URL pinned to `127.0.0.1` with explicit `ALMA_PORT` validation.

### Known limitations

- Alma's plugin provider API does not forward model pricing to the native picker, so prices are shown only in the dashboard catalog.
- The dashboard webview can intermittently repaint blank on some Alma 0.4.305x builds; the panel avoids flex/grid, sticky layers, hover rules, and heavy shadows, and caps catalog rows to reduce the risk. Reopening the panel repaints it.
