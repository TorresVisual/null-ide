'use strict';

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { findProjectDir } from '../followAlong';
import { ContextModel, ContextSettings, SessionInfo, buildModel, iconKey, matchSession } from './claudeContext';
import { registerContextPanel } from './contextPanelView';
import { registerContextToolbar } from './contextToolbar';
import { registerContextTree } from './contextTreeView';
import { FollowState, SessionCache, advance, listSessions } from './transcriptReader';

// The only file that decides which Claude session is focused. Read-only: it never spawns,
// never writes and never calls a network. Design: docs/specs/claude-context-design.md

export interface ContextSnapshot { available: boolean; title?: string; model?: ContextModel }

const CLAUDE_PANEL = 'claudeVSCodePanel';
const DEBOUNCE_MS = 250;

export class ContextTracker implements vscode.Disposable {
  private readonly emitter = new vscode.EventEmitter<ContextModel | undefined>();
  readonly onDidChange = this.emitter.event;
  // Fires on every refresh: the focused session's transcript may have grown.
  private readonly refreshed = new vscode.EventEmitter<void>();
  readonly onDidRefresh = this.refreshed.event;
  private focused: SessionInfo | undefined;

  private readonly cache: SessionCache = new Map();
  private readonly watchers = new Map<string, fs.FSWatcher>();
  private readonly disposables: vscode.Disposable[] = [];
  private timer: NodeJS.Timeout | undefined;
  private lastLabel: string | undefined; // label of the last focused Claude tab in this window
  private follow: FollowState | undefined;
  private model: ContextModel | undefined;
  private available = false;
  private lastKey = '';
  private title: string | undefined;

  constructor() {
    const schedule = () => this.schedule();
    this.disposables.push(
      this.emitter,
      this.refreshed,
      vscode.window.tabGroups.onDidChangeTabs(schedule),
      vscode.window.tabGroups.onDidChangeTabGroups(schedule),
      vscode.workspace.onDidChangeWorkspaceFolders(schedule),
      vscode.workspace.onDidChangeConfiguration(e => {
        if (e.affectsConfiguration('null.claude.context')) this.refresh();
      }),
    );
    this.refresh();
  }

  readonly settings = (): ContextSettings => {
    const cfg = vscode.workspace.getConfiguration('null.claude.context');
    return {
      windowSize: cfg.get<'auto' | number>('windowSize', 'auto'),
      warnTokens: cfg.get<number>('warnTokens', 150_000),
      highTokens: cfg.get<number>('highTokens', 300_000),
    };
  };

  current(): ContextModel | undefined {
    return this.model;
  }

  // The session of the focused Claude tab, else the newest one.
  session(): { file: string; title: string } | undefined {
    return this.focused && { file: this.focused.file, title: this.title ?? 'Claude Code' };
  }

  // The focused Claude tab only: a tab that matches no transcript keeps its own label and gets no
  // other session's data. With no Claude tab focused yet, the session the meter shows.
  focusedSession(): { title?: string; file?: string } {
    const label = this.focusedLabel();
    const own = label === undefined || (this.focused !== undefined && matchSession(label, [this.focused]) !== undefined);
    const title = own ? this.title : label;
    return { title: title === 'Claude Code' ? undefined : title, file: own ? this.focused?.file : undefined };
  }

  snapshot(): ContextSnapshot {
    return { available: this.available, title: this.title, model: this.model };
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
    for (const w of this.watchers.values()) w.close();
    this.watchers.clear();
    this.disposables.forEach(d => d.dispose());
  }

  private schedule(): void {
    if (this.timer) return; // not reset: constant writes by other sessions must not hold it back
    this.timer = setTimeout(() => { this.timer = undefined; this.refresh(); }, DEBOUNCE_MS);
  }

  private projectDirs(): string[] {
    const root = path.join(os.homedir(), '.claude', 'projects');
    const dirs: string[] = [];
    for (const f of vscode.workspace.workspaceFolders ?? []) {
      if (f.uri.scheme !== 'file') continue; // remote transcripts live on the remote host
      const dir = findProjectDir(root, f.uri.fsPath);
      if (dir && !dirs.includes(dir)) dirs.push(dir);
    }
    return dirs;
  }

  private watch(dirs: string[]): void {
    for (const dir of dirs) {
      if (this.watchers.has(dir)) continue;
      try {
        const w = fs.watch(dir, (_event, name) => {
          if (!name || String(name).endsWith('.jsonl')) this.schedule();
        });
        w.on('error', () => { w.close(); this.watchers.delete(dir); });
        this.watchers.set(dir, w);
      } catch { /* directory vanished; retried on the next refresh */ }
    }
  }

  private focusedLabel(): string | undefined {
    const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
    if (tab && tab.input instanceof vscode.TabInputWebview && tab.input.viewType.endsWith(CLAUDE_PANEL)) {
      this.lastLabel = tab.label;
    }
    return this.lastLabel;
  }

  private refresh(): void {
    const dirs = this.projectDirs();
    this.watch(dirs);
    // ponytail: lists every transcript on each change (cached by mtime+size); fine for hundreds, index if it ever lags.
    const sessions: SessionInfo[] = dirs.flatMap(d => listSessions(d, this.cache));
    const label = this.focusedLabel();
    const picked = (label !== undefined ? matchSession(label, sessions) : undefined) ?? sessions.reduce<SessionInfo | undefined>((a, b) => (!a || b.mtimeMs > a.mtimeMs ? b : a), undefined);

    let model: ContextModel | undefined;
    if (picked) {
      if (this.follow?.file !== picked.file) this.follow = undefined;
      this.follow = advance(picked.file, this.follow);
      this.title = picked.title ?? this.follow.title ?? picked.prompt ?? 'Claude Code';
      model = buildModel(this.follow.usage, this.title, this.settings());
    } else {
      this.follow = undefined;
      this.title = undefined;
    }
    this.available = picked !== undefined;

    void vscode.commands.executeCommand('setContext', 'null.claude.context.available', this.available);
    void vscode.commands.executeCommand('setContext', 'null.claude.context.bucket', model?.bucket ?? 'unknown');
    void vscode.commands.executeCommand('setContext', 'null.claude.context.icon', iconKey(model));
    const key = JSON.stringify([this.available, this.title, model]);
    if (key !== this.lastKey) {
      this.lastKey = key;
      this.model = model;
      this.emitter.fire(model);
    }
    this.focused = picked;
    this.refreshed.fire();
  }
}

export function registerClaudeContextFeature(context: vscode.ExtensionContext): ContextTracker {
  const tracker = new ContextTracker();
  context.subscriptions.push(
    tracker,
    vscode.commands.registerCommand('_null.claude.context.snapshot', () => tracker.snapshot()),
    vscode.commands.registerCommand('null.claude.context.reveal', async () => {
      await vscode.commands.executeCommand('workbench.view.extension.null-workspace');
      await vscode.commands.executeCommand('null.claudeContextView.focus');
    }),
  );
  registerContextTree(context, tracker);
  registerContextPanel(context, tracker);
  registerContextToolbar(context, tracker);
  return tracker;
}
