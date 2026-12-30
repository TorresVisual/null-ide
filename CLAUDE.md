# CLAUDE.md

This file provides guidance to Claude Code when working with code in this repository.

## Project Overview

**Null IDE** is a custom desktop code editor (Windows, plus a Linux x64 tar.gz/deb) built on VSCodium. Binary `null.exe` (`null .`). The full build runs in GitHub Actions (`windows-2022`, `ubuntu-22.04`): do **not** run it locally. The developer authors source changes locally.

## Read before working on

| Working on | Read first |
|---|---|
| `build.yml`, packaging, releases, Linux, remote support, `product.json`, `workbench/`, upstream bumps | `docs/agents/build.md` |
| A built-in extension | its section in `docs/agents/extensions.md`, then `extensions/<name>/CLAUDE.md` if there is one |
| `patches/` or any change to VS Code's own source | `patches/CLAUDE.md` |
| `setup/`, `shell-ext/`, `launcher/` | the `CLAUDE.md` in that directory |

## Repository Layout

```
├── .github/workflows/
│   └── build.yml              # Build, package, and release pipeline
├── extensions/                # One dir per built-in extension (see "Built-in Extensions")
├── archive/
│   └── wooting-analog/        # Archived, not built by CI — depth-sensitive key actions for Wooting keyboards
├── setup/                     # null-setup (Rust workspace: core + Tauri app)
├── launcher/                  # null_launcher.exe: standalone project picker started by the jump list (Rust lib + Tauri shell + plain JS page)
├── shell-ext/                 # Win11 native Explorer context menu extension
│   ├── widgets/               # null_widgets.exe: desktop widgets host (CTest-covered core + Win32/Direct2D shell)
│   ├── src/                   # C++ IExplorerCommand implementation
│   ├── deps/wil/              # Microsoft WIL headers (fetched by CI)
│   └── AppxManifest.xml       # Sparse APPX manifest (ExternalLocation install)
├── icons/                     # Source icons used by the build (icon.svg is the master); also Null.VisualElementsManifest.xml (Win10 tile metadata)
├── patches/                   # Git-format patches applied against the VS Code source tree
├── scripts/                   # check-widgets.ps1 (manual run for the desktop widgets), fake-release.mjs, gen-builtins.mjs, merge-json.js, convert-icons.js, stamp-icon/ (icon into `null.exe`; own lockfile, so `npm ci` there before its test), linux-deb-metadata.mjs (Debian template rewrite), linux-smoke.sh (Linux artifact smoke test), windows-smoke.mjs (starts the packaged Windows zip in CI), build-local.ps1 (CI mirror), sync-local.ps1 + reload-local.ps1 (fast local iteration)
├── workbench/
│   ├── custom.css             # Injected as null-custom.css into workbench.html
│   ├── splash.js              # Runs in <head> before the workbench (no Node/AMD)
│   ├── letterpress-dark.svg   # Empty-editor watermark — dark variant (∅ symbol)
│   └── letterpress-light.svg  # Empty-editor watermark — light variant
├── docs/                      # specs/; agents/ (notes for Claude); wiki/ is the GitHub Wiki source (publish with /wiki-sync); index.html is the GitHub Pages homepage
└── product.json               # Deep-merged into vscode/product.json before build
```

## Built-in Extensions

Seventeen ship: `null-theme`, `null-icons`, `null-tools`, `null-notes` (the default `.md` editor), `null-cpp`, `null-actions`, `null-accounts`, `null-format`, `null-music`, `null-activity`, `null-startup`, `null-env`, `null-sync`, `null-devcontainer`, `null-unreal`, `null-database`, `null-blender`.

Conventions for every extension with a `src/`:
- `out/` is tracked in git. After editing `src/`, run `npm run compile` in that extension and commit the refreshed `out/` (repo uses `chore: refresh <ext> compiled output` commits). Never hand-edit `out/`.
- Webview scripts without imports (null-actions, null-activity, null-music, null-startup, null-tools) are built by `scripts/bundle-webview.mjs`: a new source file goes into the matching `tsconfig.webview-*.json` `include` list, after what it depends on.
- `npm test` runs an explicit list of `out/**/*.test.js` files in `package.json`'s `test` script; a new test file is silently skipped until added there.
- State kept between runs goes through `openState` (`src/fileStore.ts`), not `context.globalState`: VS Code reverts `globalState` after writes. `workspaceState` is safe. `fileStore.ts` is one file copied into each extension that needs it; change all copies together (`node --test scripts/state-store.test.mjs`).
- A new extension must be added to the compile and copy lists of both `build.yml` jobs, unless listed under `unshipped` in `setup/builtins.config.json` (`node --test scripts/gen-builtins.test.mjs` fails otherwise).
- A machine-local extension (one that must run on the UI side during remote development) declares `extensionKind: ["ui"]`.
- `extensions/null-notes/app/` is a git submodule: never edit it here; run `git submodule update --init` after cloning. Saving rewrites only edited blocks (#170, #173).
- The `.blend` icon in null-icons is the unmodified official logo, a trademark: do not recolour or edit it.

## Scope Constraints

- Work only inside `D:\Coding\Apps\null-ide\` and its subdirectories.
- Do not touch system PATH, registry, or any existing VS Code/VSCodium installation outside this repo's installer scripts.
- Full builds normally run in GitHub Actions, not locally. `scripts/build-local.ps1` is the exception: it mirrors the `build-windows` job for iterating on `build.yml`, `shell-ext/`, `setup/`, or the VSCodium/VS Code patch/merge steps — things `scripts/sync-local.ps1` can't reach. Don't run it without being asked; it takes tens of minutes and needs Node, Rust, CMake, VS2022 installed (see the script's header for the full list).
- Iterate locally with `scripts/sync-local.ps1` (pushes compiled extensions + workbench assets into an installed Null IDE), then `scripts/reload-local.ps1` — `Developer: Reload Window` still serves cached `null-custom.css` / `null-splash.js`. The `/verify-local` skill runs the sync and then the integration specs; run `reload-local.ps1` yourself to see CSS or splash changes.
- Do not set the Microsoft extension gallery env var silently; document it in the README only.

## Checks and git

- The check commands are `checks` in `.exec.yml`; run the ones that match what you changed. Integration tests run only on request.
- Commit directly on `main`; upstream VSCodium bumps arrive as PRs. Push after issue work; push small fixes only when asked.
