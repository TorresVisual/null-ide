# Build, release and upstream notes

Moved out of the root `CLAUDE.md`. Read before touching `build.yml`, packaging, releases, remote support, `product.json`, `workbench/` or the upstream version.

## Remote development

- **Remote development** (#85): `jeanp413.open-remote-wsl` / `open-remote-ssh` bundled as built-ins (Open VSX VSIXes, versions pinned via `OPEN_REMOTE_*_VERSION` in `build.yml`, mirrored in `build-local.ps1`). They connect to a Null-repacked VSCodium REH server. Its `out/` is bundled from patched source by `scripts/build-remote-server.sh <vscodium-src> <tag> <work-dir>` (own clone; VSCodium's `patches/` and `patches/linux/`, not `patches/linux/client/`, then `patches/`; the stock server's `product.json` and `package.json` version, so the commit and server settings match the stock server); Node and native modules stay stock. CI appends that `out/` and the workspace-side built-ins (`null-env`, `null-cpp`, `null-format`, `null-actions`, `null-notes`, Code Spell Checker, plus the patched `terminal-suggest`, `markdown-language-features` and `ms-vscode.js-debug` while patches 015/016 and 031 exist) to the stock tarball via `tar @archive` (keeps exec bits), fails if the result lacks patch 028's check, and publishes `null-reh-linux-{x64,arm64}.tar.gz` on the Null release; `release` in the stamped `product.json` is that release's tag. `serverApplicationName` stays `codium-server` (the launcher script inside the tarball), `serverDataFolderName` is `.null-server`. The remote caches a server per VSCodium commit, so a built-in change without a VSCodium bump needs `~/.null-server/bin/<commit>` deleted (`release-notes.mjs` says so on every such release). Machine-local extensions (`null-tools`, `null-accounts`, `null-music`, `null-startup`, `null-activity`, `null-sync`, `null-blender`) declare `extensionKind: ["ui"]`. Not yet verified end to end in a CI-built package; non-tag builds publish no server

## How the Build Works

The entire build runs in GitHub Actions on a `windows-2022` runner — do **not** try to run it locally.

1. Clone VSCodium at `VSCODIUM_TAG` and VS Code at the matching `MS_TAG`.
2. Delete the files VSCodium's `patches/*.json` list (`scripts/apply-vscodium-actions.mjs`; its test is `node --test scripts/apply-vscodium-actions.test.mjs`), apply VSCodium's own patches, then every `patches/*.patch` in name order (`git apply --ignore-whitespace`).
3. Deep-merge `product.json` overlay into `vscode-src/product.json`.
4. `npm ci && npm run compile` in each TS extension, and the null-notes build and tests (`null-notes` builds its webview from the `app/` submodule; `null-tools`, `null-cpp`, `null-actions`, `null-accounts`, `null-format`, `null-music`, `null-activity`, `null-startup`, `null-env`, `null-sync`, `null-devcontainer`, `null-unreal`, `null-database`, `null-blender`).
5. Copy all seventeen built-in extensions into `vscode-src/extensions/` (their `CLAUDE.md` files are deleted after the copy); bundle Code Spell Checker from `CSPELL_TAG`.
6. Replace upstream icons with files from `icons/`.
7. Copy `workbench/custom.css` → `null-custom.css` and `workbench/splash.js` → `null-splash.js` into the source tree; inject `<link>` / `<script>` tags into `workbench.html`.
8. `npm ci && npx gulp vscode-win32-x64` produces `VSCode-win32-x64/`.
9. Build Win11 shell extension: fetch WIL headers, compile DLL with CMake + MSVC, pack and sign sparse APPX (`null-shell-ext.appx`). Run CTest (the desktop widgets host's tests) and copy `null_widgets.exe` to the install root.
10. Stamp version, commit hash, and server URL into the build output's `product.json`; replace letterpress SVGs; stamp the icon into `null.exe` with `scripts/stamp-icon/` (`resedit`).
11. Build `setup/` with cargo (`cargo test`, then `cargo build --release`); ship `null-setup.exe` as `setup/null-setup.exe`; `null-setup` registers natively.
12. Test and build `launcher/` (`cargo test --locked`, `node --test launcher/ui-tests/launcher-model.test.mjs`, `cargo build --release --locked`); `null_launcher.exe` is copied into the install root next to `null.exe` (patch 001 starts it from the jump list).
13. `Compress-Archive` → `null-ide-win32-x64-<tag>.zip`; `scripts/windows-smoke.mjs` unpacks it, starts `null.exe` with a throwaway profile and fails the job unless the extension host starts, the app stays up and no extension fails to activate (test: `node --test scripts/windows-smoke.test.mjs`); the setup stub → `NullIDESetup-<version>.exe`; all uploaded to the GitHub Release (tag builds) and as workflow artifacts. The release body comes from `scripts/release-notes.mjs` (highlights from `docs/specs/` + `docs/plans/` added since the previous `v*` tag, then commits grouped by Conventional Commit type); `node --test scripts/release-notes.test.mjs` covers its pure parts.

### Linux (`build-linux` job)

- Runs on `ubuntu-22.04`, parallel to `build-windows`; a Linux failure never blocks the Windows release. `workflow_dispatch` input `build_linux` (default true); tag pushes always build it.
- Applies `patches/` plus VSCodium's `patches/linux/` and `patches/linux/client/` (with `!!PLACEHOLDER!!` values substituted by `sed`), then the overlay `patches/`.
- Packages with VS Code's own `gulp vscode-linux-x64` and the `vscode-linux-x64-prepare-deb` / `-build-deb` tasks. `scripts/linux-deb-metadata.mjs` rewrites the Debian templates so the deb never registers Microsoft's apt repository; it throws on upstream drift.
- `scripts/linux-smoke.sh` installs, launches and removes both artifacts before publishing.
- Assets: `null-ide-linux-x64-<tag>.tar.gz` (+ `.sha256`) and `null-ide-linux-x64-<tag>.deb`. Windows assets are `null-ide-win32-x64-<tag>.zip` (+ `.sha256`). Only x64; no rpm, AppImage, arm64 or Linux self-update.

## Updating the Upstream Version

1. The separate `.github/workflows/upstream-check.yml` workflow (Mondays 06:00 UTC, or manual dispatch) opens a PR automatically if VSCodium has a new release (needs repo setting Actions → "Allow GitHub Actions to create and approve pull requests"). The PR body says whether all patches apply against the new MS tag; a failing check opens it as a draft.
2. To bump manually: edit the root `VSCODIUM_TAG` file (or pass `vscodium_tag` when dispatching `build.yml`).
3. Verify any patches in `patches/` still apply cleanly against the new MS tag.

VSCodium trails VS Code by several releases, so the same workflow's `vscode-releases` job also opens a *Review VS Code 1.x release notes* issue for each VS Code stable release after `Last reviewed` in `docs/vscode-tracking.md` (#115). `/vscode-watch` triages those (Backport / Adapt / Wait / N/A) into that tracker; a bump PR asks you to reconcile rows up to its `MS_TAG`.

## Key Build Variables (`build.yml`)

| Variable | Purpose |
|---|---|
| `VSCODIUM_TAG` (root file, not an env var) | VSCodium release tag to build against |
| `APP_NAME` | Binary name (`null`) |
| `APP_NAME_LONG` | Display name (`Null IDE`) |

## product.json Overlay

Values in `product.json` are deep-merged (our values win) over the VSCodium/VS Code defaults. Key fields set here:

- `nameShort`, `nameLong`, `applicationName` — branding
- `extensionsGallery` — VS Marketplace service URLs
- `defaultColorTheme`, `defaultIconTheme` — point to built-in extensions
- `configurationDefaults` — seed user settings (telemetry off, custom theme, etc.)
- `enableTelemetry: false`
- `reportIssueUrl`, `releaseNotesUrl` — point to this repo

## CI Pipeline Triggers

```yaml
on:
  workflow_dispatch:       # Manual run; optionally override vscodium_tag
  push:
    tags: ['v*']          # Tag a release → builds and publishes to GitHub Releases
```

## Workbench Assets

`workbench/custom.css` and `workbench/splash.js` are injected into `workbench.html` at build time. They run in the Electron renderer process.

Constraints for `splash.js`:
- Runs in `<head>` before VS Code's workbench initialises
- `require` (Node.js) is **not** available (contextIsolation)
- The AMD loader is **not** available (VS Code 1.99+ uses ESM)
- Only DOM APIs and synchronous script execution are safe
