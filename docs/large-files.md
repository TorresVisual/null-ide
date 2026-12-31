# Large-file performance

Measured with [`scripts/bench-editor.mjs`](../scripts/bench-editor.mjs):

```powershell
node scripts/bench-editor.mjs
```

It starts the installed Null IDE with a throwaway profile, so windows open while it runs. Keep them visible and do not type into them.

## Baseline

Null IDE 1.143.1 on Windows 11, one run per case, 2026-12-31. `null` is the app as shipped. `bare` is the same app without Null's built-in extensions and editor settings.

| File | Variant | Open ms | Type ms (median / p95) | Cursor ms | Scroll ms | Jump to end ms | Memory MB |
| --- | --- | --- | --- | --- | --- | --- | --- |
| lines-100.ts | null | 204 | 18 / 50 | 12 / 13 | 81 / 101 | 111 | 1650 |
| lines-100.ts | bare | 163 | 14 / 29 | 11 / 13 | 10 / 13 | 14 | 1598 |
| lines-10k.ts | null | 283 | 14 / 32 | 12 / 15 | 57 / 86 | 121 | 2439 |
| lines-10k.ts | bare | 201 | 15 / 34 | 11 / 13 | 9 / 14 | 31 | 2283 |
| lines-100k.ts | null | 374 | 17 / 90 | 12 / 16 | 84 / 98 | 131 | 6311 |
| lines-100k.ts | bare | 377 | 16 / 34 | 11 / 15 | 8 / 12 | 28 | 4379 |
| lines-400k.ts | null | 632 | 13 / 16 | 12 / 13 | 32 / 79 | 124 | 8591 |
| lines-400k.ts | bare | 635 | 12 / 32 | 11 / 14 | 7 / 9 | 19 | 7661 |
| long-line-5mb.json | null | 302 | 93 / 106 | 38 / 44 | 117 / 125 | 254 | 1191 |
| long-line-5mb.json | bare | 278 | 90 / 148 | 34 / 37 | 15 / 17 | 281 | 1237 |

Cursor, scroll and typing columns are median / p95. Memory is the private bytes of the whole process tree and varied by about 1 GB between runs of the same case.

## What it shows

- Typing does not get slower from 100 to 100,000 lines. VS Code draws only the visible lines and tokenizes incrementally.
- The slower scroll and jump times of `null` come from `editor.smoothScrolling`, which animates each scroll. With only that setting off, `lines-10k.ts` measured 13 / 21 ms scroll and 34 ms jump to end.
- A 5 MB single line makes typing take about 90 ms with and without Null's additions. That is VS Code's own editor.

## Decided (#22)

- Smooth scrolling stays on: the time is an animation, not a blocked window.
- Fixes cover what Null IDE adds. VS Code's own editor, including the long-line typing delay, is not patched.

## VS Code's limits

| Over | Effect |
| --- | --- |
| 300,000 lines or 20 MB | No syntax highlighting from the editor's tokenizer |
| 50 MB | Extensions do not receive the file |
| 100 MB (`workbench.editorLargeFileConfirmation`, set by Null) | Asks before opening |
