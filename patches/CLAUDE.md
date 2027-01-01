# Patches

Workbench chrome customisations (CSS/JS injection, icon swaps) are handled by direct file injection rather than patches — that proved fragile across VS Code version bumps. `patches/` is for changes that must touch VS Code's own source (such as a workbench.ts startup hook). Number 002 is retired (VSCodium 1.143 no longer rewrites the file it repaired):

- `001-jumplist-recent-projects.patch` — sources the Win taskbar jump list's Recent Projects from null-tools
- `003-null-dashboard-startup.patch` — opens the Null Dashboard on startup
- `004-null-dashboard-help-welcome.patch` — wires the dashboard into Help > Welcome
- `005-claude-code-command-center-button.patch` — restores the icon and chevron on the command-center Claude split button; shown by the `null.claude.installed` context key that null-tools sets (never gate it on the Claude extension's own keys: an update removed one and hid the button)
- `006-settings-toc-split-extensions.patch` — splits the Settings editor's Extensions node into Null / Installed Extensions / Built-in Extensions sections
- `007-accounts-menu-null-accounts.patch` — the Accounts menu lists null-accounts' accounts (read from the `null.accounts.menu` context key, each row with its round `data:` picture or provider glyph, the host dimmed after the name, and a "Project: <folder>" heading) and drops VS Code's provider-session and Settings Sync / Copilot / Edit Sessions / tunnel rows; the activity-bar Accounts button shows the picture under `null.accounts.avatar`
- `008-git-commit-message-check.patch` — `smartCommit` calls `null.commitMessage.check` (null-tools) and aborts with its reason; no-op when null-tools is absent
- `009-safe-mode.patch` — `--safe-mode`: the enablement check disables user extensions and Null-owned built-ins (`isDisabledInSafeMode`); core status bar item, `[Safe Mode]` title suffix and Restart in Safe Mode / Restart Normally commands; `reload({ safeMode })`; main-process failed-start counter (`safe-mode-state.json`, offers safe mode after 3 failed starts). Pure parts have `node --test patches/test/*.test.mjs`. Design `docs/specs/safe-mode-design.md`
- `010-startup-snapshot.patch` — stamps extension activations (`activationStartedAt` / `activationEndedAt`) and registers the internal command `_null.startup.snapshot` for null-startup; the pure builder is covered by `node --test patches/test/*.test.mjs`
- `011-compile-cache-rm-retries.patch` — retries the temp-dir cleanup in `build/lib/nodeCompileCache.ts` (VS Code 1.140+ launches the built app to generate the Node compile cache; on Windows the extension host still holds `exthost.log`, so the first `rm` fails with EBUSY and fails the whole gulp build)
- `012-color-ring-picker.patch` — core's color picker (editor hover and the standalone picker, the only two users of `ColorPickerWidget`) shows a hue ring + inscribed saturation/lightness triangle (`colorPickerRing.ts`) instead of the saturation box and hue strip; the opacity strip stays. The ring owns its hue because HSL has none at greys. Pure math has `node --test patches/test/*.test.mjs`. Design `docs/specs/core-color-picker-design.md`; not yet visually verified in a CI build
- `013-extension-packaging-emfile.patch` — `build/lib/extensions.ts` reads each packaged extension file into a buffer instead of opening a `createReadStream` per file; all streams open at once and Windows caps Node at about 8192 open files, so the gulp build failed with `EMFILE` (v1.0.23 packaged ~10k extension files, over half from null-markdown)
- `014-terminal-reject-unsafe-completions.patch`, `015-terminal-suggest-trusted-shell-env.patch`, `016-markdown-preview-error-as-text.patch` — temporary backports of the VS Code 1.149.1 security fixes (upstream commit in each patch header); delete all three once the `MS_TAG` being built is 1.149.1 or newer, together with the copy of `terminal-suggest` and `markdown-language-features` into the remote server tarballs (`build.yml`, "Build remote servers")
- `017-*.patch` to `036-*.patch` — temporary backports of the VS Code 1.145.3 security fixes, one upstream commit each (named in the patch header), without upstream's tests; `031` takes js-debug 1.140.1 from its public release. Delete all of them once the `MS_TAG` being built is 1.145.3 or newer, together with the copy of `ms-vscode.js-debug` into the remote server tarballs. `026` is a debugger hardening from the same release with no advisory. The WSL/SSH server gets these fixes too: `scripts/build-remote-server.sh` bundles its JavaScript from patched source. The "Build remote servers" step proves it by looking for `028`'s `_validateDestinationAndGetIsSameOrigin` in each tarball, so keep that check pointing at patched code when these patches go
- `037-electron-43.10.1.patch` — temporary: builds with stock Electron 43.10.1 for the V8 `JSON.parse` memory corruption fix (CVE-2026-143945); `build/checksums/electron.txt` is that release's `SHASUMS256.txt`. Delete once VSCodium ships an Electron with the fix. A patch that changes the Electron version also needs both `node_modules` cache keys in `build.yml` bumped, because they don't include it

To add a patch against the VS Code source:
```bash
cd vscode-src
# Make the change, commit it
git add -p && git commit -m "feat: describe change"
git format-patch HEAD~1 -o ../patches/
```

Patches apply **after** VSCodium's own patches, against the VS Code commit at `MS_TAG`. Every patch here also has to apply to the server source (the Linux set without `patches/linux/client/`, `scripts/build-remote-server.sh`), and its server-side changes run in WSL/SSH windows. When rebasing to a new upstream, re-export with `git format-patch`.
