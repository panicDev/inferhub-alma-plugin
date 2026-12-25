# Contributing

Thanks for taking a look at the InferHub plugin for Alma. This project is a zero-runtime-dependency TypeScript plugin; please keep it that way.

## Requirements

- [Bun](https://bun.sh) 1.4+ (build and test runner)
- TypeScript 6.0+ (`tsc` on `PATH`)
- Alma for manual panel checks (optional for code-only changes)

## Checks before a pull request

Every change must pass the same three gates CI runs:

```bash
bun build --target node --format esm --external electron --external zod src/main.ts --outfile /tmp/check.mjs
tsc --noEmit
bun test
```

To run them automatically on commit:

```bash
git config core.hooksPath .githooks
```

`bun test --coverage` also works locally; the suite keeps `src/core` above 60% line coverage.

## Project layout

| Path | Contents |
| --- | --- |
| `src/main.ts` | Entry point declared by `manifest.json`; wires the modules |
| `src/plugin/` | Alma-facing plumbing: types, keys, provider, commands, status bar |
| `src/features/catalog/` | InferHub catalog client and `Enable All Models` sync |
| `src/features/usage/` | Usage endpoints, parsers, and the 60-second endpoint cache |
| `src/features/dashboard/` | Panel controller, panel HTML/CSS/JS, payload view |
| `src/shared/` | Formatting, host URL, icon, ambient declarations |
| `tests/` | `bun:test` suite mirroring `src/` (`plugin/`, `features/`, `shared/`) |

## Conventions

- Zero runtime dependencies. Build tooling uses Bun and the system TypeScript only.
- No `any` in `src/`; use the structural types in `src/plugin/types.ts`.
- Keep `src/shared` and `features/*/view.ts` pure: no plugin context or network side effects outside the API clients in `features/usage` and `features/catalog`.
- The panel avoids flex/grid layout and `:hover` rules, and keeps pointer events on buttons only. This works around a host webview repaint bug — please verify any CSS change with a pointer sweep over the panel.
- Add a regression test for every bug fix.

## Changing the panel

1. Edit `src/ui/panel.ts` (single template string: styles, markup, script).
2. Run the three gates above.
3. Reload the plugin and open `InferHub: Usage Dashboard` in Alma to verify rendering and interactions.
4. Keep the payload small: send pre-formatted rows from `src/core/view.ts` rather than raw endpoint data.

## UI regression harnesses

Two dev-only tools live in `tools/` and are not shipped with the plugin:

```bash
bun tools/panel-preview.ts    # writes /tmp/panel-preview.html with Demo / Worst case / Empty / One / 1,000 rows
bun tools/layout-shift.ts     # headless Chrome CLS probe at 390px and 1440px (needs google-chrome)
```

Use the preview harness after any panel change, and run the shift probe when you add or resize anything above the tables.

## Releasing

1. Bump `version` in `manifest.json`.
2. Run the three gates and `bun test --coverage`.
3. Tag the commit and share the GitHub URL; users install via Settings → Plugins → Install → GitHub URL.
