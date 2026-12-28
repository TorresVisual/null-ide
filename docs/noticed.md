# Noticed

- 2026-12-28: CI runs extension tests only for `null-notes`; a failing test in another extension does not stop a release build.
- 2026-12-28: `scripts/linux-smoke.sh` passes once any log file exists and the process lives, so a Linux build with a blank window would pass; `windows-smoke.mjs` waits for the extension host.
- 2026-12-28: `@types/vscode` in the extension lockfiles (1.150) is ahead of the VS Code that VSCodium ships (1.143), so the compiler accepts APIs that do not exist in the built IDE.
- 2026-12-28: CI never starts `null-setup.exe`'s wizard or `null_launcher.exe`, so a Tauri upgrade that leaves their windows blank would ship unnoticed.
- 2026-12-28: since zip 9, one release file named like `aux.js`, or ending in a dot or space, makes every update fail as "unsafe path"; no build check looks for such names.
- 2026-12-28: `D:\Coding\Apps\null-notes` has two print fixes that were never pushed (`5f285dc`, `183ccf0`); they exist only on this machine and now need a rebase onto `main`.
- 2026-12-28: the null-notes repo has open Dependabot alerts outside its npm runtime packages; no issue tracks them.
- 2026-12-28: in a debug build of Null Notes, indexing a 210k-character note took 25 s after an edit, and reopening it meanwhile showed nothing until it finished; not checked in a release build.
- 2026-12-28: `npm audit` reports 3 moderate advisories in eight extensions, from their dev dependency `glob` 13 (and `minimatch`); it only loads the integration specs, so Node's own `fs.glob` could replace it.
