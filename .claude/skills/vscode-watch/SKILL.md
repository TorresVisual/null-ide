---
name: vscode-watch
description: Review new VS Code stable releases for features Null IDE should pick up before VSCodium ships them — triage each relevant feature (Backport / Adapt / Wait / N/A), update docs/vscode-tracking.md, file Null issues for the ones to build now, and close the matching "Review VS Code 1.x release notes" issues. Use when the user runs /vscode-watch, asks to review VS Code release notes, or an upstream-check review issue is open.
---

# Watching VS Code releases

VSCodium (pinned in `VSCODIUM_TAG`) trails VS Code by several releases. This skill
catches VS Code features early so Null can backport or adapt them now. VS Code is a
reference, not a spec: adapt to Null's identity, don't copy blindly (#115).

Do not implement anything here. The only changes are `docs/vscode-tracking.md` and
GitHub issues.

## Workflow

1. **Find the range.** Read `Last reviewed: 1.N` in `docs/vscode-tracking.md` and
   `gh api repos/microsoft/vscode/releases/latest --jq .tag_name`. Review every minor
   version after `N` up to the latest, oldest first.
2. **Read the notes** for each version:
   `curl -s https://raw.githubusercontent.com/microsoft/vscode-docs/main/release-notes/v1_<minor>.md`
   (human page: `https://code.visualstudio.com/updates/v1_<minor>`).
3. **Skip noise:** Copilot/chat-only features (the Claude Code extension is Null's AI
   path), Microsoft-service features VSCodium strips, Remote/Codespaces, web-only,
   macOS/Linux-only, engineering/housekeeping sections, minor bug fixes.
4. **Triage what's left.** Check `.claude/product-audit/FEATURES.md` and the
   sections in `docs/agents/extensions.md` to see what Null already shadows, then give each
   feature one status:
   - **Backport**: lives in workbench core and is worth having now. The fix is a
     temporary `patches/` file cherry-picking the upstream commit (find it from the
     notes' linked issue/PR). Note in the issue that it must apply against the
     current `MS_TAG`.
   - **Adapt**: belongs in a Null component, or upstream changed something Null
     replaces (`null-notes` vs. the built-in Markdown preview, the dashboard vs. Welcome,
     patch 007 vs. the Accounts menu, patch 006 vs. the Settings TOC,
     `configurationDefaults` that turn it off). Build it the Null way.
   - **Wait**: good, but fine to arrive with the VSCodium bump.
   - **N/A**: doesn't fit Null.
   Security fixes follow step 5 instead of steps 3 and 4.
5. **Check security fixes**, on every run, also when there is no new minor version.
   Point releases (`1.N.1`, `1.N.3`) carry most of them, have no release notes of
   their own and can appear after `1.N+1`, so ask GitHub:
   `gh api "search/issues?q=repo:microsoft/vscode+is:issue+is:closed+label:security+closed:>YYYY-MM-DD&per_page=100" --jq '.items[] | "\(.milestone.title) #\(.number) \(.title)"'`
   with the release date of `MS_TAG` (`upstream/stable.json` in VSCodium at
   `VSCODIUM_TAG`). Page through if `total_count` exceeds 100.
   - An issue without a milestone (`null`): read it to find the fixed version.
   - Give each issue of a version newer than `MS_TAG` one verdict with its reason:
     **backport** (the code is in Null's build), **already fixed** (it is in
     `MS_TAG` or in a patch in `patches/`) or **not affected** (the code is not
     shipped). Code reachable only through agent or MCP features still ships.
   - The fix commit is linked in the issue body, or sits on `release/1.N`.
   - A fix to a bundled extension, or to code the WSL/SSH server runs, also has to
     reach the server tarballs (`patches/CLAUDE.md`).
   - Done when every such version has a tracker row and every backport has an issue.
6. **File issues** for Backport and Adapt rows through the `exec:file-issue` skill, after
   checking for duplicates (`gh issue list --search`). Each issue covers: what VS Code
   introduced (version + release-notes link), why it helps, what the Null version
   should do, how it differs from upstream, acceptance criteria, and a
   *Reconcile when VSCodium reaches 1.<minor>* note. Add `Part of #115.`
7. **Update the tracker:** add one row per non-N/A feature (`Reconciled` empty),
   group N/A ones into a single `N/A: ...` row per version only if useful, and set
   `Last reviewed` to the newest version reviewed.
8. **Close the review issues** for each finished version:
   `gh issue close <n> --comment "Reviewed; see docs/vscode-tracking.md"`.
9. **Commit** the tracker: `docs(vscode-tracking): review VS Code 1.<from>–1.<to>`.

## Reconciling on a VSCodium bump

When asked to reconcile (the bump PR body asks for it), for every row whose VS Code
version is ≤ the new `MS_TAG`: delete Backport patches, check Adapt work against the
upstream feature (drop duplicates, keep deliberate differences), then tick
**Reconciled**.

## Report

List per version: features triaged by status, security fixes by verdict, issues filed (`#123 — title`), review
issues closed, and the new `Last reviewed`.
