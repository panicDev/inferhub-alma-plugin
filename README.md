# InferHub for Alma

[![CI](https://github.com/panicDev/inferhub-alma-plugin/actions/workflows/ci.yml/badge.svg)](https://github.com/panicDev/inferhub-alma-plugin/actions/workflows/ci.yml)

Register [InferHub](https://inferhub.dev) as a model provider in Alma, with a live model catalog, a composer balance line, and a usage dashboard panel. Written in TypeScript with zero runtime dependencies.

## Features

- **Model provider** — live catalog from `/v1/models` and `/api/combos`, with alias/combo merging, cheapest ask pricing, shared reasoning levels, and theme-aware InferHub icon.
- **Composer balance line** — balance and the selected window's spend; cache hit and failure rate live in the tooltip.
- **Usage dashboard** — seven tabs (Summary, Models, Providers, Cache, Logs, Catalog, Images) with selectable ranges (`today`, `24h`, `7d`, `30d`) and USD/IDR display.
- **Images tab** — lists image-generation models cheapest-first with the per-image ask price, official price, offer count, and discount; one click copies the fully-qualified model id for use in Alma image generation.
- **Catalog sorting and filtering** — local `Cheapest`, `In $`, `Out $`, `Context`, `Name` sorting and `All`, `Discounted`, `Combos`, `Reasoning` filters; no extra API requests.
- **Low-balance warning** — optional threshold notification.
- **Practical panel details** — copy buttons on catalog and image model rows, a 100-row catalog cap with “Show all”, and the active tab is remembered across sessions.
- **Efficient by design** — a 60-second in-memory endpoint cache shares responses between the status line and dashboard, and failed endpoints degrade independently rather than blanking the whole view.

Release history: [CHANGELOG.md](CHANGELOG.md).

## Requirements

- Alma `>= 0.1.0`
- An InferHub API key
- Optional: `ALMA_PORT` when `Enable All Models` must reach Alma on a non-default port (default `23001`, loopback only)

## Installation

**From GitHub:** Settings → Plugins → Install → GitHub URL, then paste this repository URL.

**Manual:** copy this folder to `~/.config/alma/plugins/inferhub-alma/` and reload plugins (or restart Alma).

## Quick start

1. **Set your API key.** Run `InferHub: Set API Key`, sign in from Settings → Providers → InferHub, or click the `InferHub: connect` item in the composer tools row. The key is stored encrypted in Alma's plugin secret store; `INFERHUB_API_KEY` is accepted as a fallback.
2. **Enable models.** Run `InferHub: Enable All Models` to sync the full live catalog (including combos, excluding image-only models) into Alma's model picker. Re-run after InferHub adds models. To enable a subset instead, use Settings → Providers → InferHub. No model is enabled by default.
3. **Open the dashboard.** Click the `IH $...` status bar item or run `InferHub: Usage Dashboard`.

## Commands

| Command | Description |
| --- | --- |
| `InferHub: Usage Dashboard` | Show the dashboard panel |
| `InferHub: Set API Key` | Store or replace the API key |
| `InferHub: Refresh` | Clear caches and reload usage, status line, and catalog |
| `InferHub: Enable All Models` | Sync all catalog models into Alma's model picker |

## Settings

Under Settings → Plugins → InferHub:

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `range` | `today` \| `24h` \| `7d` \| `30d` | `7d` | Default spend window for the dashboard and status line |
| `refreshMinutes` | number (`1`–`120`) | `10` | Status line refresh interval in minutes |
| `showStatusBar` | boolean | `true` | Show the balance line in the composer tools row |
| `lowBalanceUsd` | number | `0` | Warn when balance falls to or below this USD amount (`0` disables) |

## Data and accuracy notes

- **Cache hit rate** is `eligibleCachedTokens / eligiblePromptTokens` — cacheable prompt tokens only, so uneligible turns do not dilute the metric.
- **IDR amounts** use the implied rate of the newest paid QRIS top-up rather than an invented exchange rate. The composer status line and dashboard share the same USD/IDR setting, so both switch together. When no paid QRIS top-up exists, IDR falls back to USD and shows a note.
- **Runway** is projected from the window's actual `since`/`until` boundaries, with the nominal range length as a fallback.
- **Partial failures** are reported per endpoint; one failing endpoint leaves the rest of the dashboard intact.
- **Catalog fallback**: an unusable catalog response never wipes a previously cached model list.
- **Model names stay clean**: Alma's plugin provider API does not expose a separate price field in the model picker, so the plugin keeps model names free of pricing and shows chat prices in the Catalog tab (USD or IDR) and image prices in the Images tab (USD per image).
- **SDK config**: one configuration per provider (`sdkType: "openai-compatible"`, `baseURL: https://api.inferhub.dev/v1`). `contextWindow`, `maxOutputTokens`, and `capabilities.reasoningLevels` come from the catalog; Alma supplies other capabilities automatically.

## Permissions

| Permission | Reason |
| --- | --- |
| `providers:manage` | Register the InferHub model provider |
| `network:fetch` | Call InferHub API endpoints |
| `network:domain:api.inferhub.dev` | `/v1` usage and model endpoints |
| `network:domain:inferhub.dev` | Management endpoints (`/api`) |
| `network:localhost` | `Enable All Models` syncs enabled models through Alma's local API |
| `settings:read` | Read plugin and display settings |

## Project structure

```text
.
├── manifest.json                  provider, commands, settings, permissions (entry: src/main.ts)
├── src/
│   ├── main.ts                    orchestrator: wiring, timers, lifecycle
│   ├── plugin/
│   │   ├── types.ts               structural types for the Alma plugin API
│   │   ├── keys.ts                API key storage and prompts
│   │   ├── provider.ts            InferHub provider registration
│   │   ├── commands.ts            command palette entries
│   │   └── status-bar.ts          composer balance line and refresh timer
│   ├── features/
│   │   ├── catalog/
│   │   │   ├── api.ts             live /v1/models + /api/combos client
│   │   │   └── sync.ts            catalog cache and Enable All Models
│   │   ├── usage/
│   │   │   └── usage-api.ts       usage endpoints, parsers, 60s endpoint cache
│   │   └── dashboard/
│   │       ├── controller.ts      panel lifecycle and messages
│   │       ├── panel.ts           dashboard HTML/CSS/JS
│   │       └── view.ts            endpoint results → dashboard payloads
│   └── shared/
│       ├── env.d.ts               ambient `process` and `bun:test` declarations
│       ├── format.ts              USD/IDR, token, duration, runway formatting
│       ├── host.ts                Alma local API base with port validation
│       └── icon.ts                official InferHub icon as inline SVG
├── assets/icon.svg                official mark, recolored to `currentColor`
├── tests/                         mirrors src: plugin/, features/, shared/
├── CONTRIBUTING.md                build, test, style, and release conventions
├── .github/workflows/ci.yml
└── .githooks/pre-commit
```bash
cd ~/.config/alma/plugins/inferhub-alma

# `bun` on PATH is enough; set BUN to Alma's bundled binary if you prefer
BUN=${BUN:-bun}

"$BUN" build --target node --format esm --external electron --external zod main.ts --outfile /tmp/check.mjs
tsc --noEmit
"$BUN" test

# Reload plugins and inspect status (ALMA_PORT defaults to 23001)
curl -fsS -X POST "http://127.0.0.1:${ALMA_PORT:-23001}/api/plugins/refresh" >/dev/null
curl -fsS "http://127.0.0.1:${ALMA_PORT:-23001}/api/plugins/inferhub-alma"
```

Enable the local quality gates with `git config core.hooksPath .githooks` after initializing the repository.
