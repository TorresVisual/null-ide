# Claude Context Meter Implementation Plan

> **For agentic workers:** See Execution Options below — the checked Execution Mode box names the REQUIRED SUB-SKILL (superpowers:executing-plans or superpowers:subagent-driven-development).

**Goal:** Show the focused Claude Code session's context usage in a tree view, a panel view and an editor-toolbar icon, read from transcripts only.

**Architecture:** A pure core (`claudeContext.ts`) turns transcript records into a `ContextModel`; a small fs layer (`transcriptReader.ts`) lists sessions and follows the focused transcript with an offset; one tracker (`claudeContextIntegration.ts`, the only file that resolves focus) publishes the model; three thin surfaces render it. Toggles are `when: config.null.claude.context.*` clauses, so no toggle code exists.

**Tech Stack:** TypeScript (CommonJS, `strict`), `node:test`, the VS Code API (`TabInputWebview`, `createTreeView` + `badge`, `registerWebviewViewProvider`), all in `extensions/null-tools`.

**Spec:** `docs/specs/claude-context-design.md` (issue #153)

## Execution Options

Leave every box below unchecked. The executing skill resolves them with
your human partner before Step 1 and checks the chosen boxes itself.

**Execution Target:**
- [ ] Current branch (no isolation)
- [ ] New feature branch (no worktree)
- [ ] Worktree (superpowers:using-git-worktrees)

**Execution Mode:**
- [ ] Inline execution (superpowers:executing-plans)
- [ ] Subagent-driven execution (superpowers:subagent-driven-development)

## Global Constraints

All paths are relative to `extensions/null-tools/` unless they start with `docs/`.

- Context tokens = `input_tokens + cache_creation_input_tokens + cache_read_input_tokens + output_tokens` of the last non-sidechain assistant record; records whose model is `<synthetic>` are skipped; after a `{"type":"system","subtype":"compact_boundary"}` record the value is unknown until the next assistant record.
- Window: model ids matching `/^claude-[a-z]+-5(-\d+)?$/` → 1,000,000; anything else → 200,000; observed tokens above the window → 1,000,000; setting `null.claude.context.windowSize` (`"auto"` or a number) overrides.
- Settings, exact names and defaults: `null.claude.context.tree` / `.panel` / `.editorAction` (boolean, `true`), `.windowSize` (`"auto"`), `.warnTokens` (`150000`), `.highTokens` (`300000`). Buckets: `ok` < warn, `warn` < high, else `high`.
- Tab label rule (copied from the extension): label is the title unchanged up to 25 characters, else the first 24 characters + `…`; untitled sessions show `Claude Code`. A label without `…` matches by equality, a label ending in `…` matches titles that start with it (minus the `…`) and are longer. Ties → newest mtime. No match → `pickNewestTranscript`.
- Ids: tab view type ends with `claudeVSCodePanel` (context key `activeWebviewPanelId == 'claudeVSCodePanel'`); view `null.claudeContextView` in container `null-workspace`; webview view `null.claudeContextPanel` in new `panel` container `null-context`; commands `null.claude.context.show.ok|warn|high`, `null.claude.context.reveal`, test seam `_null.claude.context.snapshot`; context keys `null.claude.context.available`, `null.claude.context.bucket`.
- The panel webview has no script and `default-src 'none'`. Nothing under `src/claudeContext/` may spawn, write files, or use the network. Only `usage`, `model`, `sessionId`, `aiTitle`, `customTitle` are read from a transcript; only the title is displayed.
- `out/` is tracked and never hand-edited; each new `*.test.ts` goes into **both** `tsconfig.json`'s `include` and `package.json`'s `test` script (explicit lists, silently skipped otherwise). Do not stage `out/` until Task 8.
- Test style: `import { test } from 'node:test'; import * as assert from 'node:assert/strict';`, temp dirs via `fs.mkdtempSync`.

## Review Focus

Input classes the spec implies but no requirement names; each has a test in the owning task.

1. `<synthetic>` assistant records (API errors, zero usage) after a real reply must not blank or lower the number. (Task 2)
2. A streamed message appearing in several records with the same `message.id` uses the last one. (Task 2)
3. A partial last line while Claude is writing, a truncated or deleted transcript, and a missing `~/.claude/projects` never throw. (Task 3)
4. A title whose 24th/25th UTF-16 unit splits an emoji still matches the label the extension builds with `substring(0, 24)`. (Task 2)
5. A transcript with no assistant reply yet (a new conversation) shows `—`, not an error or `0`. (Task 3)

---

## File Structure

- Create `src/claudeContext/claudeContext.ts` — pure core and types. Test `claudeContext.test.ts`.
- Create `src/claudeContext/transcriptReader.ts` — fs: `listSessions`, `advance`. Test `transcriptReader.test.ts`.
- Create `src/claudeContext/claudeContextIntegration.ts` — `ContextTracker`, `registerClaudeContextFeature`.
- Create `src/claudeContext/contextTreeView.ts` (B), `panelHtml.ts` + `contextPanelView.ts` (A), `contextToolbar.ts` (C). Test `panelHtml.test.ts`.
- Create `src/claudeContext/noSpawn.test.ts`, `src/test/suite/claudeContext.spec.ts`, `media/context-{ok,warn,high}.svg`, `media/context.svg`.
- Modify `src/extension.ts` (register after `registerRecoveryFeature`), `package.json`, `tsconfig.json`, `src/featureManifests.test.ts`, `CLAUDE.md` (null-tools).

---

### Task 1: Verify the tab-label rule on a live window (throwaway spike)

Nothing later is sound if the label rule is wrong; this task can change Task 2.

**Files:**
- Modify (temporary, reverted): `src/extension.ts`, `package.json`
- Modify: `docs/specs/claude-context-design.md` (add "Verified on a live window")

**Interfaces:** Produces: written answers to (a) the exact label of an untitled, a long-titled (>25 chars) and a renamed session tab, (b) whether a rename shows `customTitle` (record `{"type":"custom-title","customTitle":…}`) or `aiTitle`, (c) the label when the title's 24th unit splits an emoji.

- [ ] **Step 1:** Add a temporary contributed command `null.claude.context.debugTabs` that writes to an output channel "Claude Context Spike", for every tab in `vscode.window.tabGroups.all`: `label`, `isActive`, `input.constructor.name`, and for `TabInputWebview` its `viewType`; then, for the workspace's Claude project dir, each transcript's `sessionId`, its last `ai-title` and last `custom-title`.
- [ ] **Step 2:** Run `pwsh scripts/sync-local.ps1` then `pwsh scripts/reload-local.ps1` from the repo root (ask the user first; it touches their installed Null IDE).
- [ ] **Step 3:** Ask the user to open four Claude editor tabs: a fresh untitled conversation, one whose title is longer than 25 characters, one renamed with `claude-vscode.renameSessionTab`, one whose title has an emoji around character 24; run the command and paste the output.
- [ ] **Step 4:** Add "Verified on a live window" to the spec with the observed labels and which record supplies each. If any label disagrees with the Global Constraints rule, stop and revise Task 2 before continuing.
- [ ] **Step 5:** `git checkout -- src/extension.ts package.json`, then commit the spec: `git add docs/specs/claude-context-design.md && git commit -m "docs(specs): record verified tab-label rule for the Claude context meter"`.

---

### Task 2: Pure core

**Files:** Create `src/claudeContext/claudeContext.ts`, `src/claudeContext/claudeContext.test.ts`; modify `tsconfig.json` (`include`), `package.json` (`test`).

**Interfaces:** Produces (exact):

```ts
export interface ContextUsage { sessionId: string; model: string; tokens: number }
export type Bucket = 'ok' | 'warn' | 'high';
export interface ContextSettings { windowSize: 'auto' | number; warnTokens: number; highTokens: number }
export interface ContextModel { title: string; tokens: number; window: number; pct: number; bucket: Bucket; model: string }
export interface SessionInfo { sessionId: string; file: string; title?: string; mtimeMs: number }
export function readUsage(records: unknown[], previous?: ContextUsage): ContextUsage | undefined
export function latestTitle(records: unknown[], previous?: string): string | undefined
export function windowFor(model: string, observedTokens: number, setting: 'auto' | number): number
export function bucket(tokens: number, warn: number, high: number): Bucket
export function formatTokens(n: number): string
export function barGlyphs(pct: number): string
export function buildModel(usage: ContextUsage | undefined, title: string, s: ContextSettings): ContextModel | undefined
export function formatContext(m: ContextModel | undefined): string
export function matchSession(label: string, sessions: SessionInfo[]): SessionInfo | undefined
```

- [ ] **Step 1: Write the failing tests**, one `test()` each, with these assertions:
  - `readUsage sums input, cache and output tokens of the last assistant record`: two assistant records, last `{input_tokens:4,cache_creation_input_tokens:4733,cache_read_input_tokens:47392,output_tokens:857}` → `tokens === 52986`, `model` and `sessionId` from the record.
  - `readUsage ignores sidechain and synthetic records` (Review Focus 1): a real record (tokens 1000) followed by a `<synthetic>` one with zero usage and a sidechain one → `tokens === 1000`.
  - `readUsage uses the last record of a streamed message` (Review Focus 2): two records with the same `message.id`, output 1 then 857 → the 857 one wins.
  - `readUsage is unknown after a compact boundary`: real record, then `{type:'system',subtype:'compact_boundary'}` → `undefined`; a later assistant record → defined again.
  - `readUsage continues from previous`: `readUsage([], prev)` returns `prev`.
  - `latestTitle prefers the last custom-title over ai-title`; falls back to `ai-title`; `undefined` when neither.
  - `windowFor`: `claude-sonnet-5-5`, `claude-opus-5`, `claude-opus-5-5`, `claude-haiku-5-5` → 1,000,000; `claude-3-5-sonnet-20241022` and `'x'` → 200,000; `('x', 250_000, 'auto')` → 1,000,000; any model with `500000` → 500000.
  - `bucket`: 149_999→`ok`, 150_000→`warn`, 299_999→`warn`, 300_000→`high` (warn 150_000, high 300_000).
  - `formatTokens`: 812→`'812'`, 46_300→`'46.3k'`, 200_000→`'200k'`, 1_000_000→`'1.0M'`.
  - `formatContext`: model of 100_200 tokens, window 1_000_000 → `'100.2k / 1.0M (10%)'`; `undefined` → `'—'`.
  - `barGlyphs`: 10→`'▰▱▱▱▱▱▱▱▱▱'`, 0→ten `▱`, 100→ten `▰`, 150→ten `▰`.
  - `buildModel` returns `undefined` for undefined usage and clamps `pct` to 100.
  - `matchSession` cases: short title matches by equality; label of 25 chars matches equal title; `'<24 chars>…'` matches a longer title starting with those 24 and not an equal-length one; an untitled session matches `Claude Code`; two matches → the greater `mtimeMs`; no match → `undefined`; (Review Focus 4) title `'a'.repeat(23) + '😀' + 'tail'` and label `('a'.repeat(23) + '😀' + 'tail').substring(0, 24) + '…'` matches.
- [ ] **Step 2: Run to verify failure:** `npx tsc -p tsconfig.json && node --test out/claudeContext/claudeContext.test.js`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** the signatures above in `claudeContext.ts` (no imports from `vscode`). `matchSession` builds the label from the title with the same `length > 25 ? substring(0, 24) + '…'` rule instead of re-deriving prefixes, so surrogate handling matches the extension by construction.
- [ ] **Step 4: Run to verify pass:** same command. Expected: all PASS.
- [ ] **Step 5: Commit:** `git add src/claudeContext tsconfig.json package.json && git commit -m "feat(null-tools): Claude context core (usage, window, buckets, tab matching)"`.

---

### Task 3: Transcript reader

**Files:** Create `src/claudeContext/transcriptReader.ts`, `src/claudeContext/transcriptReader.test.ts`; modify `tsconfig.json`, `package.json`.

**Interfaces:** Consumes: `readUsage`, `latestTitle`, `SessionInfo`, `ContextUsage` (Task 2); `parseAppendedLines` from `src/followAlong.ts`. Produces:

```ts
export type SessionCache = Map<string, { mtimeMs: number; size: number; info: SessionInfo }>;
export interface FollowState { file: string; offset: number; usage?: ContextUsage; title?: string }
export function listSessions(projectDir: string, cache: SessionCache): SessionInfo[]
export function advance(file: string, prev: FollowState | undefined): FollowState
```

- [ ] **Step 1: Write the failing tests** (temp-dir transcripts written with helper `write(dir, id, records, mtimeMs)`):
  - `listSessions returns title (custom over ai) and mtime, skips non-jsonl and unreadable files`.
  - `listSessions reuses cache entries whose mtime and size are unchanged` (spy by mutating the file content without changing size/mtime and asserting the cached title is returned).
  - `advance reads the tail of a large file and finds the last usage`: an assistant record with usage followed by a single 600 KB `user` record, so the first 256 KiB window holds no usage → usage is still found (the window doubles).
  - `advance reports no usage for a transcript without an assistant reply` (Review Focus 5): only `user` records → `usage === undefined`.
  - `advance reads only appended lines`: append one assistant record, call `advance(file, prevState)`, `offset` moves to the new size, usage updated.
  - `advance leaves a partial last line unconsumed` (Review Focus 3): append half a JSON line, `offset` unchanged, then append the rest and a newline → usage updated.
  - `advance restarts when the file shrank or was replaced`, and `returns the previous state shape without throwing when the file is missing` (`usage` undefined).
  - `listSessions returns [] for a missing directory` (Review Focus 3).
- [ ] **Step 2: Run to verify failure** (`node --test out/claudeContext/transcriptReader.test.js`). Expected: FAIL.
- [ ] **Step 3: Implement.** `advance` initial read: last 256 KiB, doubling to at most 8 MiB until `readUsage` finds usage or the whole file is read; drop the leading partial line when the read starts mid-file; incremental read from `offset`, consuming only complete lines via `parseAppendedLines`. `listSessions` reads each transcript's last 64 KiB for titles. All fs errors are swallowed into "no data".
- [ ] **Step 4: Run to verify pass.** Expected: PASS.
- [ ] **Step 5: Commit:** `git add src/claudeContext tsconfig.json package.json && git commit -m "feat(null-tools): Claude context transcript reader"`.

---

### Task 4: Tracker

**Files:** Create `src/claudeContext/claudeContextIntegration.ts`; modify `src/extension.ts`, `package.json` (settings, `null.claude.context.reveal` command with title `Claude Context: Show`).

**Interfaces:** Consumes Tasks 2–3 and `findProjectDir`, `pickNewestTranscript` from `src/followAlong.ts`. Produces:

```ts
export interface ContextSnapshot { available: boolean; title?: string; model?: ContextModel }
export class ContextTracker implements vscode.Disposable {
  readonly onDidChange: vscode.Event<ContextModel | undefined>;
  readonly settings: () => ContextSettings;
  current(): ContextModel | undefined;
  snapshot(): ContextSnapshot;
}
export function registerClaudeContextFeature(context: vscode.ExtensionContext): ContextTracker
```

- [ ] **Step 1: Declare** the six settings and the reveal command in `package.json` with the Global Constraints names and defaults (`windowSize` type `["string","number"]`, `warnTokens`/`highTokens` number, `minimum: 1`).
- [ ] **Step 2: Implement `ContextTracker`:** on `tabGroups.onDidChangeTabs` / `onDidChangeTabGroups` resolve focus: a webview tab whose `viewType` ends with `claudeVSCodePanel` → `matchSession(label, listSessions(...))`, falling back to `pickNewestTranscript`; any other active tab keeps the last session; before any Claude tab was focused use the newest transcript. Watch the project dir with `fs.watch` for `.jsonl` changes, debounce 250 ms, then `advance` the focused transcript. A matched or fallback session without usage yields `undefined` (shown as `—`). A brand-new untitled tab matches the newest untitled session, because the label cannot tell them apart and the API exposes no tab creation time; that is accepted and documented in the spec. Try every workspace folder's project dir. Set context keys `null.claude.context.available` and `null.claude.context.bucket` (`ok|warn|high|unknown`); re-evaluate on `onDidChangeConfiguration('null.claude.context')`.
- [ ] **Step 3:** Register `_null.claude.context.snapshot` (returns `snapshot()`) and `null.claude.context.reveal` (runs `workbench.view.extension.null-workspace` then `null.claudeContextView.focus`); call `registerClaudeContextFeature(context)` from `src/extension.ts` after `registerRecoveryFeature(context)`.
- [ ] **Step 4: Verify** `npx tsc -p tsconfig.json` has no errors and `npm test` still passes.
- [ ] **Step 5: Commit:** `git add src package.json && git commit -m "feat(null-tools): track the focused Claude session's context usage"`.

---

### Task 5: Surface B, tree view

**Files:** Create `src/claudeContext/contextTreeView.ts`; modify `package.json` (view, `viewsWelcome`, hub entry), `src/featureManifests.test.ts`, `src/claudeContext/claudeContextIntegration.ts` (call `registerContextTree`).

**Interfaces:** Consumes `ContextTracker`, `formatContext`, `barGlyphs`. Produces `export function registerContextTree(context: vscode.ExtensionContext, tracker: ContextTracker): void`.

- [ ] **Step 1: Contribute** view `{ "id": "null.claudeContextView", "name": "Claude Context", "when": "config.null.claude.context.tree && null.claude.context.available" }` in `null-workspace`, a `viewsWelcome` entry for `config.null.claude.context.tree && !null.claude.context.available` ("No Claude Code session found for this workspace."), and `nullWorkspace.features` entry `{ id: "claude-context", label: "Claude Context", category: "insights", command: "null.claude.context.reveal", icon: "dashboard", description: "Context usage of the focused Claude session", order: 30 }`.
- [ ] **Step 2: Update `featureManifests.test.ts`** so `insights` expects `['Activity Dashboard', 'Startup Report', 'Claude Context']`; run it; if the order differs, set `order` greater than the other `insights` entries. Expected: PASS, including "every launcher command is declared".
- [ ] **Step 3: Implement** with `vscode.window.createTreeView('null.claudeContextView', …)`: rows title, `barGlyphs(pct)`, `formatContext(model)`, the bar row's `ThemeIcon('circle-filled', ThemeColor('charts.green'|'charts.yellow'|'charts.red'))` by bucket; `view.description = pct + '%'`; `view.badge = { value: pct, tooltip: formatContext(model) }`, both cleared when the model is `undefined` (rows then show `—`). Refresh on `tracker.onDidChange`.
- [ ] **Step 4: Verify** `npm test` passes.
- [ ] **Step 5: Commit:** `git add src package.json && git commit -m "feat(null-tools): Claude context tree view in Null Workspace"`.

---

### Task 6: Surface A, panel view

**Files:** Create `src/claudeContext/panelHtml.ts`, `src/claudeContext/panelHtml.test.ts`, `src/claudeContext/contextPanelView.ts`, `media/context.svg`; modify `package.json` (container, view, test list), `tsconfig.json`, integration file.

**Interfaces:** Produces `export function renderPanelHtml(model: ContextModel | undefined, highTokens: number, nonce: string): string` and `export function registerContextPanel(context: vscode.ExtensionContext, tracker: ContextTracker): void`.

- [ ] **Step 1: Write the failing tests** for `renderPanelHtml`: no `<script` anywhere; CSP meta contains `default-src 'none'` and `style-src 'nonce-<nonce>'` and no `script-src`; a title of `<b>x</b>` appears as `&lt;b&gt;x&lt;/b&gt;`; for window 1_000_000 and `highTokens` 300_000 the marker is at `30%` (`left:30%`); the bar fill width equals `pct`; `undefined` renders `—`; the root element has the bucket as a class (`ok|warn|high`).
- [ ] **Step 2: Run to verify failure,** then **Step 3: implement** `renderPanelHtml`, then verify PASS (`node --test out/claudeContext/panelHtml.test.js`).
- [ ] **Step 4: Contribute** `viewsContainers.panel: [{ id: "null-context", title: "Claude Context", icon: "media/context.svg" }]` and view `{ "id": "null.claudeContextPanel", "type": "webview", "name": "Claude Context", "when": "config.null.claude.context.panel" }`; implement `registerContextPanel` with `registerWebviewViewProvider`, setting `webview.html = renderPanelHtml(...)` on each `onDidChange` and when resolved (fresh nonce each time; `enableScripts` stays `false`).
- [ ] **Step 5: Commit:** `git add src package.json tsconfig.json media && git commit -m "feat(null-tools): Claude context panel view"`.

---

### Task 7: Surface C, editor-toolbar icon

**Files:** Create `src/claudeContext/contextToolbar.ts`, `media/context-ok.svg`, `media/context-warn.svg`, `media/context-high.svg`; modify `package.json`, integration file.

**Interfaces:** Produces `export function registerContextToolbar(context: vscode.ExtensionContext, tracker: ContextTracker): void`.

- [ ] **Step 1: Contribute** commands `null.claude.context.show.ok|warn|high` (title `Claude context`, icon = the matching SVG for `light` and `dark`; green/amber/red fills), hide them from `commandPalette` (`"when": "false"`), and three `editor/title` items in group `navigation@2` with `when: config.null.claude.context.editorAction && activeWebviewPanelId == 'claudeVSCodePanel' && null.claude.context.bucket == '<bucket>'`.
- [ ] **Step 2: Implement** one handler for all three commands: `vscode.window.showInformationMessage(`${title}: ${formatContext(model)}`)` using `tracker.current()` and the title from `tracker.snapshot()`. It must not reveal or depend on any other surface.
- [ ] **Step 3: Verify** `npm test` passes.
- [ ] **Step 4: Commit:** `git add src package.json media && git commit -m "feat(null-tools): Claude context icon in the editor toolbar"`.

---

### Task 8: Guards, docs, compiled output, acceptance

**Files:** Create `src/claudeContext/noSpawn.test.ts`, `src/test/suite/claudeContext.spec.ts`, `docs/specs/claude-context-test-record.md`; modify `tsconfig.json`, `package.json`, `CLAUDE.md` (null-tools), tracked `out/`.

- [ ] **Step 1: Write `noSpawn.test.ts`:** read every non-test `.ts` in `../../src/claudeContext` (relative to `out/claudeContext`) and assert none contains `child_process`, `exec(`, `spawn(`, `writeFile`, `appendFile`, `fetch(` or `http`. Run it: PASS.
- [ ] **Step 2: Write `claudeContext.spec.ts`** (same style as `src/test/suite/graph.spec.ts`; add to `tsconfig.json` `include`): the extension activates; commands `null.claude.context.reveal` and `null.claude.context.show.ok|warn|high` exist; `_null.claude.context.snapshot` resolves to an object with a boolean `available`; the six settings have the Global Constraints defaults via `getConfiguration('null.claude.context').inspect(...)`.
- [ ] **Step 3: Add a row** to `CLAUDE.md` in `extensions/null-tools/` ("**Claude context meter**": files, the three surfaces, settings, `docs/specs/claude-context-design.md`, #153).
- [ ] **Step 4: Run** `npm test` (expected: all PASS), then `/verify-local null-tools` (expected: the integration spec passes).
- [ ] **Step 5: Acceptance.** With the user, on at least three sessions of different size right after a completed turn, run `/context` and compare with the tree view; also confirm tab switching updates within about a second. Record shown vs `/context` and the percentage difference in `docs/specs/claude-context-test-record.md`. If any exceeds 5%, stop and report before committing.
- [ ] **Step 6: Commit** sources and docs: `git add src package.json tsconfig.json CLAUDE.md ../../docs && git commit -m "test(null-tools): guard and integration spec for the Claude context meter"`; then recompile with `npm run compile` and commit `out/` alone: `git add out && git commit -m "chore: refresh null-tools compiled output"`.
