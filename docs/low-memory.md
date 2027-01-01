# Low-Memory Mode

**Null: Low-Memory Mode** writes the settings below to your user settings and puts the earlier values back when you turn it off. A setting you change while the mode is on stays as you set it. The list is in [`lowMemory.ts`](../extensions/null-tools/src/lowMemory.ts).

## Measured

Measured with [`scripts/bench-memory.mjs`](../scripts/bench-memory.mjs) on Null IDE 1.143.1, Windows 11, 2027-01-01, on commit `22d94f0`. Memory is the private bytes of the whole process tree. Nothing was measured on a machine that is short of RAM.

Workload: this repository's `setup/` Rust workspace with rust-analyzer 0.3.3033, and `extensions/null-tools` for TypeScript.

| Settings | Normal | Low memory | Saved |
|---|---|---|---|
| The three Rust settings (rust-analyzer only) | 3.55 GB | 2.88 GB | 0.67 GB |
| The two TypeScript settings and the spell checker (whole IDE) | 1.38 GB | 1.21 GB | 0.17 GB |

The two groups were measured separately, one run each; two normal runs of a workload differed by less than 30 MB. The savings of single settings do not add up to the group figure, because they overlap; the smallest ones are only two to four times the difference between runs.

One setting at a time:

| Setting | Saved | In the mode |
|---|---|---|
| rust-analyzer: macro expansion and build scripts off | 0.53 GB | yes |
| rust-analyzer: cache warm-up off | 0.30 GB | yes |
| TypeScript: no automatic type downloads | 0.12 GB | yes |
| TypeScript: one server instead of two | 0.09 GB | yes |
| Spell checker off | 0.06 GB | yes |
| rust-analyzer: syntax-tree cache of 32 | none | no |
| rust-analyzer: `--all-targets` off | none | no |
| rust-analyzer: check on save off | used 0.80 GB more (one run) | no |
| Minimap off | none | no |
| Smooth scrolling, sticky scroll, bracket colours off | none | no |

clangd and the Python language servers were not measured and are not changed.

## Editing

With all six settings, typing in a 10,000-line TypeScript file took 13 and 22 ms (median, two runs), against 13 and 12 ms without them (`scripts/bench-editor.mjs`); scrolling varied too much between runs to compare. Language-server response times were not measured.
