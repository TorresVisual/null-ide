---
name: new-extension
description: Scaffold a new built-in extension under extensions/ and register it in the build, installer and local-sync lists. Use when adding a built-in extension to Null IDE.
disable-model-invocation: true
---

# New Extension

The built-in list and the conventions every extension follows are under "Built-in Extensions" in `CLAUDE.md`.

## Steps

1. **Name and one-line description.** Take them from the argument (`/new-extension null-foo "does foo"`), else ask. Names are lowercase, hyphenated, prefixed `null-`; ask before dropping the prefix.

2. **Create** `extensions/<name>/` with `package.json`, `tsconfig.json` and `src/extension.ts` (empty `activate` and `deactivate`).

3. **`package.json`:** model it on an existing extension of similar scope (`null-actions` for commands and settings, `null-theme` for a static one without TypeScript). Set `publisher: "null"`, `license: "MIT"`, `main: "./out/extension.js"`, `scripts.compile: "tsc -p tsconfig.json"`. Add `scripts.test` with the first `*.test.ts`.

4. **`tsconfig.json`:** copy the compiler options of an existing extension. `include` lists each source file by name; add every new file there.

5. **Install and compile:** `npm install`, then `npm run compile` in the new directory. Done when `out/extension.js` exists. Commit `out/` and the lockfile with the sources.

6. **Register it:**
   - `.github/workflows/build.yml`, Windows job: a `Compile <name> TypeScript` step and a `Copy-Item` line in "Copy built-in extensions".
   - `.github/workflows/build.yml`, Linux job: both `for ext in` loops (compile, copy).
   - `scripts/build-local.ps1`: both `foreach ($ext in ...)` lists.
   - `scripts/sync-local.ps1`: an entry in the extension table.
   - `setup/builtins.config.json`: an entry in `builtins`, or in `unshipped` if it must not ship (then leave it out of the build lists).

7. **Document it:** add it to the list and count in `CLAUDE.md` and give it a section in `docs/agents/extensions.md` (use `exec:sync-agent-docs`). Seeded setting defaults go in `product.json` `configurationDefaults`.

8. **Verify:** `node --test scripts/gen-builtins.test.mjs` passes.
