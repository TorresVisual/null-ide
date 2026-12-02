# Built-in extensions

Moved out of the root `CLAUDE.md`. One section per extension; read the one you are changing.

### null-theme (`extensions/null-theme/`)
Default color theme (Null Dark) via `product.json → defaultColorTheme`. Fonts: Geist Mono, JetBrains Mono, Cascadia Code.

### null-icons (`extensions/null-icons/`)
Built-in file icon theme. Set as the default via `product.json → defaultIconTheme`. Contains SVG icons for a wide range of file types and folder types.

### null-markdown (`extensions/null-markdown/`)
Enhanced markdown preview (GFM, Mermaid, KaTeX, GitHub alerts) plus the Markdown Editor, a live-preview `CustomTextEditorProvider` that is the default view of `.md` files. The webview is bundled by `npm run build` into the tracked `lib/editor.js`; `node_modules` come from `npm ci --prefix` in CI and `sync-local.ps1` does not copy them. Details: [`extensions/null-markdown/CLAUDE.md`](../../extensions/null-markdown/CLAUDE.md).

### null-format (`extensions/null-format/`)
Prettier (in-process), rustfmt and clang-format formatting providers. Editable fallback configs are `null-format.{prettier,rustfmt,clangFormat}.defaultConfig`; a project's own `.prettierrc` / `rustfmt.toml` / `.clang-format` always wins.

### null-music (`extensions/null-music/`)
Local-file music player. The extension host owns all state; sound comes from an `<audio>` element in the sidebar webview. No provider abstraction — do not add one. Details: [`extensions/null-music/CLAUDE.md`](../../extensions/null-music/CLAUDE.md).

### null-activity (`extensions/null-activity/`)
Local-only activity tracking (dashboard, git statistics, badges, WakaTime import, multi-machine sync) derived from an append-only per-window interval log. Deletion is deliberately not on `NullActivityApi`; the only network code is `gistHttp.ts`. Details: [`extensions/null-activity/CLAUDE.md`](../../extensions/null-activity/CLAUDE.md).

### null-startup (`extensions/null-startup/`)
Startup profiler. Reads data through the internal command `_null.startup.snapshot` added by patch 010; on a build without the patch nothing is recorded. Details: [`extensions/null-startup/CLAUDE.md`](../../extensions/null-startup/CLAUDE.md).

### null-env (`extensions/null-env/`)
Environment check, workspace-side. `null-format`, `null-actions` and `null-cpp` declare `extensionDependencies: ["null.null-env"]` and use its exports with no fallback; `null-tools` (UI host) reads findings through the command `null.env.getFindings`. Details: [`extensions/null-env/CLAUDE.md`](../../extensions/null-env/CLAUDE.md).

### null-sync (`extensions/null-sync/`)
Cross-device sync through one encrypted secret Gist, reached via null-accounts. `extensionKind: ["ui"]`, off by default, no UI (it exposes `NullSyncApi`). The passphrase cannot be recovered. Details: [`extensions/null-sync/CLAUDE.md`](../../extensions/null-sync/CLAUDE.md).

### null-devcontainer (`extensions/null-devcontainer/`)
Quick-and-dirty dev containers (no Microsoft extension). `extensionKind: ["ui"]`, a `resolvers`-proposal remote-authority resolver for `dev-container+<hex of local folder>`. Supports `image`, `initializeCommand` (run through `sh -c`, so Windows needs Git's `sh`), `runArgs`, `remoteUser`, `containerEnv`, `workspaceFolder` and `customizations.vscode.extensions`; nothing else. Details: [`extensions/null-devcontainer/CLAUDE.md`](../../extensions/null-devcontainer/CLAUDE.md).

### null-unreal (`extensions/null-unreal/`)
Unreal Engine project tooling, M1 and M2 (#149: summarizers, `compdb`, Open Last Log), plus the asset core (#150): `null-unreal export` has an engine commandlet (`engine/export_asset.py`) turn `.uasset` files into cached JSON/PNG/GLB under `Saved/NullUnreal/assets`. Workspace-side, activated by `workspaceContains:**/*.uproject`; Windows only, experimental; not in the REH list. Pure core (`uproject`, `engine`, `commandLine`, `logs`, `runner`, `result`, `summary`, `cli`, `shim`) tested with `node --test`; `out/cli.js` is the one place a command line is built and runs on `null.exe` with `ELECTRON_RUN_AS_NODE=1`. The Run button and Build/Test/Smoke/Generate clangd Database/Show CLI Path commands spawn it. Details: [`extensions/null-unreal/CLAUDE.md`](../../extensions/null-unreal/CLAUDE.md).

### null-database (`extensions/null-database/`)
SQLite viewer and SQL query runner on `node:sqlite` (no native addon). A new extension must be added to the compile and copy lists of both `build.yml` jobs, unless listed under `unshipped` in `setup/builtins.config.json`; `node --test scripts/gen-builtins.test.mjs` fails otherwise. Details: [`extensions/null-database/CLAUDE.md`](../../extensions/null-database/CLAUDE.md).

### null-blender (`extensions/null-blender/`)
`.blend` files (#197): a read-only editor shows the stored thumbnail and **Open in Blender**. `extensionKind: ["ui"]`. Details: [`extensions/null-blender/CLAUDE.md`](../../extensions/null-blender/CLAUDE.md).

### null-notes (`extensions/null-notes/`)
The optional Markdown editor (#158, shipped by #184: Reopen With, `priority: option`); only its built `out/` and `lib/` ship, about 25 MB. Details: [`extensions/null-notes/CLAUDE.md`](../../extensions/null-notes/CLAUDE.md).

### null-tools (`extensions/null-tools/`)
TypeScript, activated on `onStartupFinished`. Project dashboard, GitHub Issues panel, GitHub pull requests review, GitHub Actions, commit message generation/validation, in-app updater, Discord Rich Presence, Null: Setup, crash recovery, first-run choices, the Null Workspace Features hub and the commit graph. Depends on null-accounts (`extensionDependencies`); webview code in `src/webview/` compiles through separate `tsconfig.webview-*.json` projects into `lib/`. Details: [`extensions/null-tools/CLAUDE.md`](../../extensions/null-tools/CLAUDE.md).

### null-cpp (`extensions/null-cpp/`)
Symbol-aware C/C++ header/source switching (`Alt+O`), paired split editors, class scaffolding and the CMake/Make toolbar, layered on the separately installed clangd extension. Features gate on `null-cpp.isCppProject`. Details: [`extensions/null-cpp/CLAUDE.md`](../../extensions/null-cpp/CLAUDE.md).

### null-actions (`extensions/null-actions/`)
Status-bar buttons that run shell commands or VS Code commands. Terminal identity is keyed by button id, never by command text. Configured through `null-actions.buttons` or the settings panel. Details: [`extensions/null-actions/CLAUDE.md`](../../extensions/null-actions/CLAUDE.md).

### null-accounts (`extensions/null-accounts/`)
GitHub/GitLab/SSH account manager. Exports `NullAccountsApi` (`getToken` is silent unless `interactive`); secrets live in `SecretStorage`, never in settings. Binding a folder to an account wires repo-local git config, credentials and SSH keys. Details: [`extensions/null-accounts/CLAUDE.md`](../../extensions/null-accounts/CLAUDE.md).
