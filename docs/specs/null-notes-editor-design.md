# Null Notes editor in Null IDE

Status: approved, 2026-11-29. Replaces the `null-markdown` built-in with the editor from
[null-notes](https://github.com/TorresVisual/null-notes) (called "the app" below).

## Intent

Edit every Markdown file in the IDE with the app's WYSIWYG editor, so writing notes and
repo docs does not mean switching windows. The IDE does not talk to the running app and does
not need it installed: both work on the same files.

## Goals

- The app's editor is the default view of every `.md` file, locally and on WSL/SSH remotes.
- It brings maths, Mermaid, callouts, tables, wiki-links, image paste, the slash menu and
  editable diagrams.
- The IDE's own file tree, tabs, search, git and terminal are used; the app's are not
  brought along.
- Text the user did not edit stays byte-for-byte identical.
- Export to PDF works on local workspaces.
- A change in the app that would break the extension is detected from the app's repo.

## Non-goals

- Presentation mode and the `null-markdown` side preview.
- Spell check, for now.
- PDF export on WSL/SSH remotes.
- Ink editing. Ink is displayed only.
- Running code blocks.
- Split into tasks, extract to a new note, clickable cross-references, stale code-link
  warnings, code backlinks.
- Flashcards, PDF import, graph view, canvas, Bases, task view, backlinks panel.
- Rust code or a native binary in the IDE.

Menu, toolbar and slash-command entries for excluded features are removed in the IDE, so
nothing is offered that does not work.

## The safety rule comes first

The app parses a note into a document model and serialises the whole file on save. On
2026-11-28 one load-and-save through the app's `roundTripHarness` (core extensions only,
null-notes at `7c6bce5`) changed 85 of 152 tracked `.md` files in this repo (excluding
`docs/specs` and `docs/plans`), about 1,000 of 15,000 lines:

| Input | Output |
| --- | --- |
| `**bold**⏎next` (same for italic, code, link) | `**bold**next` |
| `<a id="top"></a>` | removed |
| `<p align="center"><img src="a.png"></p>` on three lines | `![](a.png)` |
| `a > b` | `a &gt; b` |
| hard-wrapped paragraph | joined into one line |

Required behaviour:

- Opening a file and changing nothing writes nothing.
- After an edit, every byte outside the edited blocks is unchanged, including frontmatter,
  line endings and the final newline.
- Inside an edited block, reformatting is acceptable and losing content is not.
- The lost space after a soft line break is fixed, since it also corrupts edited blocks and
  the app's own notes.
- A block containing HTML the editor cannot keep is editable only through Source. The same
  applies to anything else found to lose content (my call).

Proposed method, **untested**: keep each block's original source and re-serialise only the
blocks that changed. It is implemented in the app, so the desktop app gets it too. The test
corpus is this repo's `.md` files.

Passing means, for every corpus file: opening it writes nothing, and editing each block in
turn leaves all other bytes unchanged, with no exceptions. A block is a top-level block,
except in lists, where it is a single item (my call).

`null-markdown` is not removed until this passes. If the method cannot meet the rule, stop
and redesign.

## Architecture

```
null-notes (editor is edited here)      null-ide/extensions/null-notes/
  src/            ── pinned commit ──▶    app/       git submodule, never edited here
                                          webview/   mounts the editor, replaces Tauri calls
  check script    ◀── fetches ───────     src/       extension host
```

- **Extension** (new built-in `extensions/null-notes/`): a `CustomTextEditorProvider`. The
  `TextDocument` is the source of truth, so save, dirty state, git and remotes behave as
  usual. `null-markdown`'s document sync (`syncState.js`, `editorProvider.js`) is the
  starting point.
- **Webview**: the app's editor built for the browser, with `@tauri-apps/*` aliased to a
  message bridge. `vite.web.config.ts` in the app already does this kind of aliasing.
- **Pin**: a submodule at one app commit. Bumping it is deliberate, like `VSCODIUM_TAG`.
  It is the repo's first submodule, so every checkout in CI has to fetch it.

What the extension provides: read and save the document, list workspace notes (wiki-links,
embeds), read notes, read and save images, read and save diagrams, read ink, read PDF page
images, store settings, open links and code links in IDE tabs.

That list is what the editor needs, not all it can reach. Following imports from
`NoteEditor.tsx` (null-notes at `7c6bce5` plus its uncommitted changes) reaches 230 files
and 61 distinct backend calls, mostly through the app shell's stores and hooks (git,
workspace, trash, bookmarks, note actions). The bridge handles the calls listed above and
rejects or stubs the rest; cutting those imports in the app is the alternative. Two editor
features in that set run in Rust and are left out: spell check (`api.spell.*`) and code
formatting (`api.codeFormat.format`, except JSON).

Unchanged from `null-markdown`: files over 1,000,000 characters open as source, and a title
bar button switches to the IDE's text editor.

## Security

The app was built for the author's own notes; here it opens any repository's Markdown.

- The webview has a strict content security policy: no remote scripts, no inline script
  from note content.
- The extension validates every path from the webview. Reads stay inside the workspace;
  writes are limited to the document and its sidecar folders.
- No bridge message executes a process from note content.

## Check in the app repo

A script in null-notes fetches `extensions/null-notes` from the latest `null-ide` `main`
(public, no token), or uses a local checkout, and builds it against the **local** editor
source: typecheck, bundle, extension tests, and a test that backend calls are handled or
explicitly disabled. Nothing is copied into either repo.

It runs from `ci.yml` (pull requests, manual runs, releases). That does not cover a push to
`main`, so the app's `CLAUDE.md` gets a rule to run it before pushing editor changes. On
failure, either the editor change is adjusted, or the extension is updated here and its pin
moved forward.

## Changes in this repo

- Add `extensions/null-notes/`; remove `extensions/null-markdown/`.
- `build.yml` (Windows and Linux jobs, remote server extension list), `build-local.ps1`,
  `sync-local.ps1`, `setup/builtins.config.json`, README, wiki, `CLAUDE.md`.
- Only built output ships. `app/` and development dependencies are not copied into
  `vscode-src` (the `null-markdown` dev tree once risked `EMFILE` in gulp).

## Approaches considered

| Approach | Verdict |
| --- | --- |
| Extension here, editor pinned as a submodule | **Picked** |
| Extension in null-notes, released as a `.vsix` | Rejected: the extension should live here |
| Mirror the extension into null-notes | Rejected: a check that fetches it cannot go stale |
| Copy the editor source into this repo | Rejected: two forks |
| Backend through the `nullnotes` CLI | Rejected: needs the app, Windows only, offers few of the editor's calls |
| New headless binary from the app's Rust code | Deferred: none of the features needing it are wanted |
| "Open in Null Notes" button | Rejected: leaves the IDE |

## Builder's calls, approved with this design

- **Outline.** A custom editor gets no IDE Outline or breadcrumbs by default (#139), which
  corrects an earlier assumption in this design. First version: show the app's outline panel
  inside the editor tab.
- **Look.** The editor keeps the app's own styling and does not follow the IDE theme.
- **Frontmatter.** Preserved verbatim and edited through the Source button; no properties
  block, whose editing logic is in Rust.
- **Bases embeds** show a placeholder.
- **Code formatting.** The format button stays for JSON only and is hidden for other
  languages.
- **Sidecar files are never deleted.** The app removes unused assets when a note tab
  closes (`api.assets.gc`); the IDE does not.
- **Side preview.** Removing `null-markdown`'s override leaves VS Code's stock preview in
  place; leave it.
- **Bundle.** Built in CI, not tracked in git, unlike `null-markdown`'s `lib/editor.js`.
- **Location.** This file is in `docs/specs/`, following the repo.

## Prove before building the rest

1. The safety rule (above).
2. The editor mounts in a webview with the bridge, outside the app's shell and stores.
3. Undo: the editor has its own history and the workbench undoes the `TextDocument`. There
   must be one behaviour on Ctrl+Z.
4. PDF export: reuse the app's paged layout, then have an installed Edge or Chrome write the
   PDF. A webview cannot use the app's native print step. If writing the PDF directly proves
   impractical, opening the paged output in a browser is enough to ship.
5. How the check finds backend calls: all of them sit in one object in `src/lib/tauri.ts`,
   so listing that file's commands does not show which ones the editor uses, and following
   imports over-counts (see Architecture).

## Constraints

- Changes in null-notes (safety rule, embed seam, check script) are approved by the owner
  and made directly in its checkout, an exception to this repo's working scope. The work
  that was uncommitted there at measurement time shipped in v1.0.16, which does not change
  serialisation.
- Related issues to reconcile: #114, #138, #139, #140.

## Left to the builder

Bridge message format, build tool setup, settings mapping, test layout.
