# Noticed

- 2026-12-28: CI runs extension tests only for `null-notes`; a failing test in another extension does not stop a release build.
- 2026-12-28: `scripts/linux-smoke.sh` passes once any log file exists and the process lives, so a Linux build with a blank window would pass; `windows-smoke.mjs` waits for the extension host.
