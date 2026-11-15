# Claude Context Meter Design

## Goal

Show, at a glance and without typing `/context`, how full the context window of the Claude Code session the user is currently looking at is. The Claude Code extension only draws its own pie once less than 50% is left, and has no public API for context.

## Findings that shape the design

All measured on Claude Code extension 2.1.314 / Null IDE, November 2026.

- Every assistant record in `~/.claude/projects/<encoded-workspace>/<sessionId>.jsonl` carries `message.usage`. Context in use is `input_tokens + cache_creation_input_tokens + cache_read_input_tokens` of the last non-sidechain assistant record, **plus that record's `output_tokens`** (the output becomes part of the next request). Against the live `/context`: 46,004 (transcript, before adding output) vs 46.3k, and 97.2k vs 100.2k one turn later. Re-check after adding output; the acceptance test below owns the number.
- The window size is **not** in the transcript (`model` is `claude-sonnet-5-5`, no `[1m]`). The CLI reports it in `modelUsage.contextWindow` (1,000,000 for Sonnet 5.5 and Opus 5 on this account); `/context` agrees.
- `followAlong.ts` already has `findProjectDir`, `pickNewestTranscript`, `parseAppendedLines`, and `followAlongIntegration.ts` already tails the newest transcript with `fs.watch` and an offset. `interruptedSessions.ts` already reads only the head/tail 64 KB of a transcript.
- Session tabs of the extension are webview panels with view type `claudeVSCodePanel` (`TabInputWebview.viewType` is `mainThreadWebview-claudeVSCodePanel`; the context key `activeWebviewPanelId` is `claudeVSCodePanel`). The panel title is the session title; the extension itself maps tab to session by label. The transcript holds `{"type":"ai-title","aiTitle":…,"sessionId":…}` records.
- The sidebar session is a webview *view* (`claudeVSCodeSidebar`), not a tab: there is no way to tell which session it holds or whether it has focus.
- `claude -p "/context" --resume <id>` works on 2.1.314 (no API call), but it is undocumented, starts a second CLI process (hooks, MCP servers), becomes a paid prompt when the command is not recognized (one run cost $0.36), and recomputes from *today's* config rather than what the session sent (17.3k vs a real 12.4k). **Rejected.**
- A transcript-only category breakdown was prototyped and scored against two live `/context` tables. System prompt, skills and custom agents land within about 6%; Memory files (−23%), MCP instructions (−53%) and System tools (unexplained) do not, so Messages as the residual is off by up to 15% in small sessions. A flat characters-per-token ratio cannot fix that without a tokenizer. **Dropped for now**; see Non-goals.
- The Claude Code `statusLine` setting is not shown by the extension. Whether its script runs inside the extension is unverified. Not used.

## Scope

In: the total and the window, for the focused Claude session, shown in three places (all on by default, each with its own setting).
Out: the `/context` category breakdown (revisit only if the total proves useful and someone asks; the prototype numbers above are the starting point), notifications of any kind (the meter is passive; a one-time toast at the red line can be added later), history or charts, any write action (compact, clear), a list of other sessions (only the focused one is shown), remote windows (transcripts are on the remote host; follow how `followAlong` behaves there), the **sidebar** session (the user works in editor tabs only).

## Decisions made with the user

- Editor tabs only; the sidebar session is not supported.
- Only the focused session is shown, on every surface. Focus moving to a non-Claude tab keeps the last Claude session.
- The percentage is measured against the full window, as `/context` does (not against the auto-compact threshold).
- Warning levels are **absolute tokens**, because cost follows tokens: amber from 150k, red from 300k, both settings.
- After `/compact`, or when usage cannot be read, show `—`, never a stale or guessed number.
- Accuracy bar: within 5% of `/context` on three sessions.
- Ties between sessions with the same tab label go to the most recently written transcript (not `—`); this knowingly trades the "blank over wrong" rule for usefulness.
- Before any Claude tab has been focused in a window, show the newest transcript of the workspace.
- A GitHub issue is filed (via `/file-issue`) after this doc is approved.

Anti-goals (a failure even if it works): spawning `claude`, calling any API, writing under `~/.claude`, showing or storing message text. Only `usage`, `model`, `sessionId` and `aiTitle` are read, and only the title is displayed.

## Design

All new code is in `extensions/null-tools/src/claudeContext/`. No patches, no new extension.

### 1. Core (`claudeContext.ts`, no `vscode` import)

- `readUsage(lines)`: last non-sidechain assistant record per `message.id` (a streamed message can appear in several records; take the last), returns `{ tokens, model, sessionId }`. After a `/compact` (compact-boundary or summary record) there is no usage until the next assistant turn: report `unknown` rather than the pre-compact number.
- `windowFor(model, observedTokens, setting)`: setting `null.claude.context.windowSize` is `"auto"` or a number. Auto looks the model up in a small table (Claude 5 family 1,000,000, anything unknown 200,000) and bumps to 1,000,000 when observed tokens exceed the window (proof of a larger one). **My call:** a table, because the transcript has no window field; the setting is the escape hatch when Anthropic changes it.
- `latestTitle(tail)`, `matchSession(label, sessions)`: copies the extension's own rule (read from extension 2.1.314: `QCe` builds the label, `exe` matches it). The label is the session title unchanged when it has at most 25 characters, the first 24 characters plus `…` when longer, and `Claude Code` when the session has no title. So: a label without `…` must equal the title (after trim); a label ending in `…` matches any title that starts with the label minus the `…` and is longer than it. `Claude Code` matches untitled sessions. One match wins; several → the most recently written transcript; none → `pickNewestTranscript`. A renamed tab (`claude-vscode.renameSessionTab`) may not be in `ai-title`; verify where a rename is stored (build step one).
- `bucket(tokens, warn, high)`: `ok` below `warnTokens`, `warn` below `highTokens`, else `high`. Defaults 150,000 and 300,000.
- `format(tokens, window)`: `100.2k / 1.0M (10%)`, or `—` when unknown.

### 2. Tracker (`claudeContextIntegration.ts`, the only `vscode` file besides the three surfaces)

- Focus: `window.tabGroups.onDidChangeTabs` / `onDidChangeTabGroups`. If the active tab is a webview with a view type ending `claudeVSCodePanel`, resolve its label to a session (above). Any other active tab keeps the last Claude session; until a Claude tab has been focused in this window, show the newest transcript of the workspace.
- Data: tail the focused transcript with `fs.watch` and an offset, reusing `findProjectDir` / `pickNewestTranscript` / `parseAppendedLines` from `followAlong.ts`; on a session switch read the last 256 KB once. Debounce renders by about 250 ms. Never read a file more than once per change.
- Workspace folders: try every folder's project dir; the first with a match wins.
- Publishes one model (`{ title, tokens, window, pct, bucket, model } | unknown`) and sets the context keys `null.claude.context.available` and `null.claude.context.bucket`.

### 3. Surfaces (built in this order: B, A, C)

Settings `null.claude.context.tree`, `.panel`, `.editorAction`, all default `true`; `windowSize` above; `warnTokens` (150000) and `highTokens` (300000).

**B. Tree view** `null.claudeContextView` in the `null-workspace` container (next to Features and Graph; pattern: `portsTreeView.ts`). Rows: session title, `▰▱▱▱▱▱▱▱▱▱`, `100.2k / 1.0M`, the bar row tinted by bucket. `TreeView.description` is `10%` and `TreeView.badge` shows the percentage on the container icon (badges cap near 99, so tokens cannot go there; exact tokens are in the row and tooltip). Welcome content when `available` is false.

**A. Panel view** `null.claudeContextPanel`, a webview view in a new `panel` container `null-context` (per the VS Code docs, extensions can only contribute containers to `activitybar` and `panel`; the user can drag the view to the secondary side bar). **My call:** no script at all. The host rewrites `webview.html` on each update (progress bar filled against the full window with a marker at `highTokens`, exact numbers, model, bucket colour); a strict CSP with no `script-src` removes the CSP problems the commit graph buttons had.

**C. Editor-toolbar action** on Claude tabs: three commands (`null.claude.context.show.ok|warn|high`, one SVG each in `media/`) shown in `editor/title` with `when: activeWebviewPanelId == 'claudeVSCodePanel' && null.claude.context.bucket == '<bucket>'`. Menu titles are static, so the exact number is only on click: it shows an information message with title, tokens and window, and nothing else (it must work with the other surfaces switched off). The weakest surface; kept because it sits where the user looks.

## Constraints

- `out/` is tracked; recompile and commit refreshed output. New test files go into `package.json`'s explicit `test` list or they are silently skipped.
- Pure core tested with `node --test` and fixture transcripts copied from real ones (strip message text; keep `usage`, `model`, `ai-title`).
- Add one `nullWorkspace.features` entry (its command focuses view B); `featureManifests.test.ts` checks the command exists.
- Update `extensions/null-tools/CLAUDE.md` with a row for this feature.

## Acceptance

1. The shown total is within 5% of `/context` on at least three sessions of different size, taken right after a completed turn. Record the numbers (as `null-setup-updater-test-record.md` does).
2. With two Claude editor tabs open, switching tabs changes the shown session within about a second.
3. A session with an identical title to another still shows one of them, never an error.
4. Nothing spawns and nothing under `~/.claude` is written: a test greps `src/claudeContext/` for `child_process`, `exec`, `spawn`, `writeFile`, `appendFile`, `fetch` and fails on any hit.
5. `/verify-local null-tools` passes the integration spec for B, A and C.

## Approaches considered

- **Data source.** (1) Read transcripts, chosen. (2) Headless `claude -p /context`: rejected (above). (3) Status-line script feed: exact window and percentage straight from the engine, but unverified in the extension and no focus mapping; may be added later as a higher-precision feed behind the same model.
- **Placement.** The user chose all three surfaces, all on by default, built B → A → C.
- **Focus.** Active-tab label → session title (chosen). Newest-transcript-only is the fallback, not the design, because parallel sessions are normal.

## Left to the builder

- Verify first, before any UI: that the label rule above holds on a real window for untitled, long-titled and renamed sessions, and that a rename is stored as a `custom-title` record (`{"type":"custom-title","customTitle":…}`, seen in real transcripts) which overrides `ai-title`.
- Compact detection and the exact record shape after `/compact`.
- Icon art for C, wording of welcome content, bar glyphs.

## Verified on a live window

Spike on Null IDE with Claude Code 2.1.314, 15 November 2026 (`debugTabs` command, since removed).

| Tab label | Transcript title (`ai-title`) | Rule |
|---|---|---|
| `Null-database` | `Null-database` | ≤ 25 chars, unchanged |
| `Claude-context plan` | `Claude-context plan` | ≤ 25 chars, unchanged |
| `Null accounts causing re…` | `Null accounts causing recurring issue` | first 24 chars + `…` |
| `Context tracking in Clau…` | `Context tracking in Claude Code extension` | first 24 chars + `…` |
| `Claude Code` | (no title record) | untitled |

- `TabInputWebview.viewType` is `mainThreadWebview-claudeVSCodePanel`, so `endsWith('claudeVSCodePanel')` is right. The existing `claudeTabIntegration.ts` compares it with `===` against `claudeVSCodePanel` and so never matches; that is a separate bug.
- The label rule matches every observed tab. The untitled tab (the one focused at the time) had no obvious matching session: the newest untitled transcript was hours older than the others, so "newest untitled" is a weak guess, as already accepted.
- **Not verified:** a tab renamed with `claude-vscode.renameSessionTab` (no `custom-title` record existed in any listed transcript, so the precedence of `customTitle` over `aiTitle` rests on the earlier real-transcript observation), and a title with an emoji at the 24th/25th unit (covered by a unit test that builds the label with `substring(0, 24)` as the extension does). A renamed tab that does not match falls back to the newest transcript.
