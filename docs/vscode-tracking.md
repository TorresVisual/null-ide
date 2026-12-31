# VS Code feature tracking

Null IDE builds on VSCodium, which trails VS Code by several releases. This list
catches VS Code features early so we can backport or adapt them now instead of
waiting for the VSCodium bump (#115).

**Last reviewed: 1.151** (backfilled 1.129–1.135, already in the 1.135 build, so those rows are ticked as reconciled)

The `upstream-check` workflow opens a *Review VS Code 1.x release notes* issue for
every stable release after the version above; `/vscode-watch` works through them
and moves the line forward.

## Statuses

| Status | Meaning |
|---|---|
| Backport | Core workbench change: cherry-pick the upstream commit as a temporary `patches/` file |
| Adapt | Build it into a Null extension/component, the Null way (also features shadowed by `null-notes`, the dashboard, patch 007, ...) |
| Wait | Worth having, but fine to arrive with the VSCodium bump |
| N/A | Doesn't fit Null IDE |

Backport and Adapt rows get their own Null issue; an Adapt row marked *on hold*
has none yet. When a VSCodium bump reaches a row's version, reconcile it: drop the
backport patch, or check the adaptation against the real upstream feature, then
tick **Reconciled**.

## Features

| Feature | VS Code | Status | Null issue | Reconciled |
|---|---:|---|---|---|
| Security fix: V8 memory corruption in `JSON.parse` (CVE-2026-143945). Upstream patched its own Electron build; Null moves to a stock Electron that has it (43.10.1 or later) | 1.151.1 | Backport | #233 | |
| Rust/WebAssembly diff algorithm is now the default (continues the 1.148 row) | 1.151 | Wait | — | |
| Markdown editor: Alt+click opens a file link to the side (the notes editor opens links without regard to modifiers); middle-click opens it in a modal editor (`workbench.editor.openLinksInModalOnMiddleClick`) | 1.151 | Adapt | on hold | |
| Markdown editor: edit Mermaid flowcharts on the diagram (experimental `markdown-mermaid.interactiveEditing.enabled`); the notes editor edits their source, revisit once it leaves experimental | 1.151 | Wait | — | |
| JavaScript debugger: attach through `edge://inspect` / `chrome://inspect`, about 45% less startup overhead | 1.151 | Wait | — | |
| N/A: GitHub environments and automations, Mark All as Done for quick chats, cloud-session computer use and port forwarding, Apple container, agent handoffs, programmatic tool calling, image generation, agent-assisted testing, Markdown editor gutter insert menu (the notes editor's `/` menu already inserts tables, code blocks and Mermaid), end of macOS Ventura / Sonoma and armhf support, Local harness removal | 1.151 | N/A | — | |
| SHA-256 Git repositories (64-character commit hashes): the commit graph and PR diffs in `null-tools` accept them (#232); built-in Git's support arrives with the bump. **Reconcile when VSCodium reaches 1.150**: confirm the built-in Git and Null's features agree on a SHA-256 repository | 1.150 | Adapt | #232 | |
| Multi diff editor shows each file in its own card (`multiDiffEditor.experimental.variant`; `noCards` restores the old layout) | 1.150 | Wait | — | |
| Action list in new untitled files is now on by default (`workbench.editor.experimental.emptyEditorHintActions`, continues the 1.148 row); on reconcile, check that it offers no Copilot-only actions in Null | 1.150 | Wait | — | |
| GPU renderer on Windows: ClearType text, no drift at 125% / 175% scaling, notebook cells (experimental `editor.experimentalGpuAcceleration`) | 1.150 | Wait | — | |
| Icon pickers search aliases, tags, categories and descriptions | 1.150 | Wait | — | |
| N/A: multi-root Agents window sessions, resuming agent sessions after restart, BYOK keys and model routers on remote agent hosts, continue on web / phone, inbox follow-up and priority features, sandbox dependency repair and profiles, Modern color file icons (`null-icons` provides file icons), debug session context in chat, `workspace.isAgentManaged` | 1.150 | N/A | — | |
| Security fixes: code execution through terminal completion labels and the shell-reported environment, HTML injection in the Markdown preview's missing-file page | 1.149.1 | Backport | #230 | |
| PDF preview: read-only viewer with search, outline, zoom and Source Control diffs | 1.149 | Wait | — | |
| Faster, lighter syntax highlighting with WebAssembly (experimental `editor.textMateWebAssembly`) | 1.149 | Wait | — | |
| GPU-accelerated editor rendering (experimental `editor.experimentalGpuAcceleration`) | 1.149 | Wait | — | |
| Integrated browser: **Duplicate Tab** | 1.149 | Wait | — | |
| `Ctrl+K =` makes editor groups the same size | 1.149 | Wait | — | |
| N/A: agents in Dev Containers, Branch Changes base branch, session grid shortcuts, PR comments and test-file grouping in the Agents window, model router editor, `/security-review` secret detection, chat response statistics, Wayland keyboard layouts (Linux only), 1.149.1 fixes in agent tools (task creation, network filter) | 1.149 | N/A | — | |
| New-tab button in the editor tab bar (experimental `workbench.editor.newTabButton`) | 1.148 | Wait | — | |
| Centered action list in empty untitled files (experimental `workbench.editor.experimental.emptyEditorHintActions`) | 1.148 | Wait | — | |
| Rust/WebAssembly diff algorithm (`diffEditor.diffAlgorithm: advanced-wasm`), more than 2× faster at the median | 1.148 | Wait | — | |
| Floating comment control beside the code (experimental `comments.thread.experimental.style`) | 1.148 | Wait | — | |
| Integrated browser: `workbench.browser.userAgent` and HTTP Basic sign-in | 1.148 | Wait | — | |
| N/A: Agent Host chat performance and keep-awake, Inbox mode, Remote Environments editor and troubleshooting, worktree cleanup, agent Dev Containers, sandbox profiles, fullscreen MCP Apps, agent shell password prompts, Agent Host Protocol 1.1, smaller VS Code CLI | 1.148 | N/A | — | |
| Markdown editor: edit tables cell by cell | 1.147 | Adapt | on hold | |
| Markdown editor: collapsible `<details>` / `<summary>` sections | 1.147 | Adapt | on hold | |
| Integrated browser: preview remote HTML files, pick it as the opener for external links, `workbench.browser.dimOnOverlay` | 1.147 | Wait | — | |
| Modern UI: panel corners and spacing (`workbench.sizeCustomizations`), connected panel and side bar tabs | 1.147 | Wait | — | |
| N/A: Send Later, drafts, GitHub Environments, Dev Container chat state, Inbox mode, model routers and comparison, HTML previews and visuals in agent responses, automations, assisted permissions, Agents window panels and extension info, chat screenshots / markup / attachment pills, Skills over MCP, browser use, sandbox permissions, enterprise harness and shell rules, GitHub Pull Requests 0.180 (not bundled), `editor.aiStats` removal, macOS and 32-bit ARM deprecations | 1.147 | N/A | — | |
| Markdown preview: Mermaid 12; the stock preview now carries it, so a VSCodium bump delivers it (`null-markdown` is gone, #185) | 1.146 | Wait | — | |
| Integrated browser: copy a local HTML file's `file://` address | 1.146 | Wait | — | |
| N/A: Local harness deprecation, Inbox mode and session list actions, chat windows, Agents window extensions, model comparison, canvases, computer sharing, virtual repositories in the Agent Host, Copilot CLI handoff, background send, Skills over MCP, permission prompts and sandbox masking, Welcome focus outline (the Null Dashboard replaces Welcome), enterprise proxy / help links / canvas controls | 1.146 | N/A | — | |
| Security fixes: 16 of 17 (Workspace Trust bypasses, MCP, JavaScript debugger, extension gallery text, UNC media, CSS injection, browser upload, agent local commands), patches 017–036 (026 has no advisory). The `serve-web` one does not affect Null, which ships no tunnel CLI. The WSL/SSH server itself stays stock (see `patches/CLAUDE.md`) | 1.145.3 | Backport | #231 | |
| `!` exception patterns in `files.exclude` / `search.exclude` keep chosen files visible inside excluded folders | 1.145 | Wait | — | |
| N/A: remote agent previews and canvases, mixed harnesses, automations, Copilot harness and working set, sandbox guidance, chat verbosity / performance / attachments, MCP app tools and allowlists, built-in preview Mermaid subgraph titles, Timeline API finalized, GitHub Pull Requests 0.176 (not bundled), enterprise plugins, Blobby game, removed agent tools | 1.145 | N/A | — | |
| Issue Reporter wizard (`issueReporter.wizard.enabled`): single-page form, attachments, own window, `issueReporter.additionalRepositories`; revisit if Null points it at its own repo | 1.144 | Wait | — | |
| Terminal: `terminal.integrated.windowsReparentConsoleWindow` (default on) opens dialogs from CLI tools in front of VS Code on Windows | 1.144 | Wait | — | |
| N/A: cloud tasks / automations / remote environments, Agent Host Protocol, Copilot Fusion and model comparison, image generation, computer use, canvases, assisted permissions, session composer controls, Copilot Memory, worktree storage, agent customizations / connectors / marketplace, moving chats and nested sessions, session group icons, voice conversations, enterprise permission / session defaults, extensions in the Agents window, GitHub Pull Requests 0.174 stacked PR banner (not bundled), publishing with `vsce --oidc` Trusted Publishing (Null publishes no Marketplace extensions) | 1.144 | N/A | — | |
| Diagnostic limits: editor highlight limit raised from 500 to 5,000 per file, per-collection source limit of 1,000, and a language status warning when either is hit | 1.143 | Wait | — | ✓ |
| Multi-file diff editor file list (experimental `multiDiffEditor.experimental.fileList`): A/M/D/R list or tree beside commit / stash diffs; relevant to the commit graph in `null-tools` once stable | 1.143 | Wait | — | ✓ |
| N/A: Copilot harness as default and working set, compare models, worktree storage reclaim, session activity bar, empty Files tab, local Copilot models, Voice Mode OpenAI models, sandbox certificate trust / policy, multiple steering messages, canvases, detached background shell output, enterprise OTel / managed models / plugins, Claude and Codex sessions, Copilot CLI install | 1.143 | N/A | — | ✓ |
| Markdown editor: paste images (#138), Outline view and breadcrumbs (#139), hover copy button on code blocks (#140). The three issues were for `null-markdown` and are closed (#186); the Null Notes editor (#158) owns Markdown editing. **Reconcile when VSCodium reaches 1.142**: check the notes editor for each and file a `null-notes` issue for any gap | 1.142 | Wait | #158 | |
| Markdown editor: Rename Symbol (F2) on file links; needs a rename round-trip from the webview to the language server | 1.142 | Wait | — | ✓ |
| Markdown editor: editing mode shows each source line on its own visual line; Null's caret-reveal markers are a deliberate difference | 1.142 | Wait | — | ✓ |
| `editor.occurrencesHighlightFromAllProviders`: merge document highlights from all providers instead of only the top-priority one | 1.142 | Wait | — | ✓ |
| N/A: Copilot harness as default, canvases, moving chats between folders/worktrees, Agents window layout scope / panel alignment, harness name in chat titles, stopping background shells, BYOK `statefulResponses`, Windows sandboxing deprecation, redesigned model picker, enterprise policy routing / permission modes / DWORD policies, Python Environments fixes (extension not bundled), GitHub Pull Requests 0.170 stacked PRs on by default (not bundled) | 1.142 | N/A | — | ✓ |
| Spreading block paste: with `editor.multiCursorPaste: spread`, pasting a copied block at a single cursor distributes its rows across successive lines (`full` pastes the whole block) | 1.141 | Wait | — | ✓ |
| Modern UI polish (frosted glass overlays `workbench.modernUIFrostedGlass`, `connected`/`pill` tab styles); only with experimental `workbench.experimental.modernUI` | 1.141 | Wait | — | ✓ |
| Compact layout density now also applies to editor windows via `window.density.layout` (continues the 1.136 row) | 1.141 | Wait | — | ✓ |
| N/A: Copilot harness and sandboxing, worktree cleanup, session grid / filters / nested-session read status, background shells, Codex and external-session handoff, remote file download, Dev Container samples, Blobby pet, MCP discovery in Customizations, stacked PRs (GitHub Pull Requests 0.168, not bundled), multiple GitHub Enterprise instances (`github-enterprise.uris`; `null-accounts` wraps the github.com session only), enterprise managed settings and telemetry identity | 1.141 | N/A | — | ✓ |
| `editor.selectedTextMatchMode`: choose case-sensitive / insensitive selection highlighting independent of the Find widget | 1.140 | Wait | — | ✓ |
| `git.worktreeSymlinkFolders` (experimental): symlink ignored folders such as `node_modules` into new worktrees; revisit if Null grows a worktree workflow | 1.140 | Wait | — | ✓ |
| N/A: Copilot harness, HydraFusion, multi-folder sessions, remote agent delegation, Dev Container cleanup/startup, welcome phrases, composer controls, persistent progress, terminal output reflow in chat, multiple chats in the editor window, MCP portable config files, confetti accessibility signal, macOS terminal font rendering, `authIssuers` proposed API (`null-accounts` uses its own providers), enterprise minimum-version / Auto tier / OTel identity | 1.140 | N/A | — | ✓ |
| Word wrap indicators: an arrow at the wrap column marks lines that wrap | 1.139 | Wait | — | ✓ |
| Bracket auto-close no longer inserts a duplicate closing bracket when a matching one already follows | 1.139 | Wait | — | ✓ |
| N/A: remote Dev Container agent sessions, faster/compact/filterable session lists, in-place session rename, `sessions.showChatTabs`, pet naming contest, `authSessionExpiration` proposed API, Linux desktop file renames | 1.139 | N/A | — | ✓ |
| N/A: agent sessions in local Dev Containers, Automations sharing, Codex harness and quick chats, on-demand agent SDK download, PRs from agent sessions, session cleanup / attention badge, unified workspace picker, per-theme chat backgrounds, Voice Mode session awareness | 1.138 | N/A | — | ✓ |
| Smart diff editor layout: Inline / Side by Side / Automatic picker in **More Actions > Diff View**, shared by regular, multi-file and Changes diffs | 1.137 | Wait | — | ✓ |
| Binary files stay visible in multi-file diffs with a "Binary file changed" placeholder and **Open Diff** | 1.137 | Wait | — | ✓ |
| GitHub issue/PR links in the Markdown editor show live title and state (experimental `markdown.experimental.richLinks.enabled`); revisit for the notes editor once it leaves experimental | 1.137 | Wait | — | ✓ |
| N/A: Automations, Voice Mode, GitHub issue/PR as chat context and in the Agents window, VS Code pet, quick chats to workspace sessions, agent-queued messages, agent host, GitHub Pull Requests extension 0.166 (not bundled; `null-tools` owns the Issues panel), MHTML in integrated browser, Entra ID private marketplace sign-in | 1.137 | N/A | — | ✓ |
| Compact layout density (`window.density.layout`, needs experimental `workbench.experimental.modernUI`) | 1.136 | Wait | — | ✓ |
| Word wrap accounts for injected text width (color decorators, inlay hints, breakpoint placeholders) | 1.136 | Wait | — | ✓ |
| Terminal: no 5 s delay when extensions run commands once shell integration is ready (helps `null-actions` buttons) | 1.136 | Wait | — | ✓ |
| N/A: agent merge, multi-root agent sessions, session/chat hierarchy, chat backgrounds, agent notifications, agent host, dictation policies, Agents-window accessibility badge, integrated-browser spell check | 1.136 | N/A | — | ✓ |
| Auto-reload HTML files in the integrated browser (`workbench.browser.autoReloadOnFileChange`); open HTML in the integrated browser by default via `workbench.editorAssociations` | 1.133 / 1.134 | Wait | — | ✓ |
| Hold Alt on an editor tab's close button to **Close Other Editors** | 1.134 | Wait | — | ✓ |
| Hybrid Markdown editor (Agents window only, experimental; Markdown diffs from 1.132): rendered, editable, with agent comments. Built as the Null Notes editor (#158; the earlier `null-markdown` editor, #114, was dropped); reconcile against the real feature once it leaves experimental | 1.131 / 1.132 | Adapt | #158 | ✓ |
| Built-in dictation in editors, chat and terminal (`dictation.enabled`, experimental; shell-aware terminal cleanup from 1.132) | 1.131 | Wait | — | ✓ |
| Terminal: `terminal.integrated.resizeDimensionsOverlay.enabled`, `accessibleViewPreserveCursorPosition: always`, clickable file links for `diff.mnemonicPrefix` paths | 1.130 / 1.131 | Wait | — | ✓ |
| Modern UI preview (`workbench.experimental.modernUI`); **Reopen Editor With** submenu in the editor toolbar | 1.129 | Wait | — | ✓ |
| `customEditors.priority` per editor mode (text vs. diff) proposed API; relevant to `null-notes`, which registers a custom editor | 1.129 / 1.132 | Wait | — | ✓ |
| N/A: agent host and Agents window changes, side chats, grid / side-pane layouts, prompt timeline, find and sticky scroll in chat, Rubber Duck, Agent Plugins, Claude/Copilot model mixing, external agent session handoff, chat turn usage, local harness sandboxing, Copilot BYOK / prompt-to-skill migration / `!` commands / timestamps / credit usage, GitHub Enterprise in the agent host, VS Code pet, subagent info, commenting on elements in the integrated browser | 1.129–1.135 | N/A | — | |
