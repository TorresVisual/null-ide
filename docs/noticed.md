# Noticed

- 2026-12-28: CI runs extension tests only for `null-notes`; a failing test in another extension does not stop a release build.
- 2026-12-28: `scripts/linux-smoke.sh` passes once any log file exists and the process lives, so a Linux build with a blank window would pass; `windows-smoke.mjs` waits for the extension host.
- 2026-12-28: `@types/vscode` in the extension lockfiles (1.150) is ahead of the VS Code that VSCodium ships (1.143), so the compiler accepts APIs that do not exist in the built IDE.
- 2026-12-28: CI never starts `null-setup.exe`'s wizard or `null_launcher.exe`, so a Tauri upgrade that leaves their windows blank would ship unnoticed.
- 2026-12-28: since zip 9, one release file named like `aux.js`, or ending in a dot or space, makes every update fail as "unsafe path"; no build check looks for such names.
- 2026-12-28: `D:\Coding\Apps\null-notes` has two print fixes that were never pushed (`5f285dc`, `183ccf0`); they exist only on this machine and now need a rebase onto `main`.
- 2026-12-28: the null-notes repo has open Dependabot alerts outside its npm runtime packages; no issue tracks them.
- 2026-12-28: in a debug build of Null Notes, indexing a 210k-character note took 25 s after an edit, and reopening it meanwhile showed nothing until it finished; not checked in a release build.
- 2026-12-28: two Null IDE windows can interleave in `null-accounts` git sync (`gitCredentials.ts` writes back a record it read before awaiting git; `gitWiring.ts` can save the other window's value as `previous`), which can leave a token in the OS store or lose a hand-set git identity.
- 2026-12-28: since `0dbba17` (glob 15) the `null-accounts` integration specs run in another order and the commit-signing spec times out (passes at `b87b1a4`); the spec runners add files in unsorted `glob` order, so specs depend on what ran before them.
- 2026-12-29: a new Claude Code tab with no transcript yet makes the context meter and the Claude Commands panel show the newest other session (`claudeContextIntegration.ts`), told apart only by its title.
- 2026-12-29: the mesh viewer's Skeleton button likely draws nothing: `webview/mesh.ts` passes the skinned mesh to `SkeletonHelper`, which only finds bones below it, and glTF puts them beside it (nothing showed on a test model, old and new three).
- 2026-12-30: VS Code 1.150.0 (microsoft/vscode#334881, read tool across sessions on remote hosts) and 1.151.0 (#352400, credentials in Linux packaging) each have a security issue that no release review has judged; Null may lack the first.
- 2026-12-30: `null-notes` `note-read` checks the note extension on the name, not on where a link leads (`workspaceNotes.ts` `openablePath`), so an `x.md` link in a workspace to `.env` is returned to page script.
- 2026-12-30: `encodeProjectPath` (`extensions/null-tools/src/followAlong.ts`) keeps `.`, `_` and spaces, but Claude Code names its transcript folder with `-` for them. In such a project the context meter, Claude Commands and the session title of quick capture find no sessions.
- 2026-12-31: two windows starting together before `<extension>.storeId` exists can each pick a folder (`fileStore.ts`), so what one window writes in that moment is lost. Only on the first start after the store is introduced.
- 2026-12-31: VSCodium has not released since 1.143.17232 (2026-10-28), while VS Code is at 1.151.1; Null's upstream bumps wait on it, so later VS Code security fixes arrive only if backported by hand.
- 2026-12-31: the README's built-in extension table lacks `null-database` and `null-blender`, so users cannot learn from it that either ships.
