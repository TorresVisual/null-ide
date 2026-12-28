'use strict';

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { randomBytes } from 'crypto';
import type { ContextTracker } from '../claudeContext/claudeContextIntegration';
import { ChangeLog, filesFor } from './changes';
import { Command, CommandLog } from './commandLog';
import { CommandFollow, followCommands, readSavedOutput } from './commandReader';
import { CommandView, PanelView, renderCommands, renderPage, stripAnsi } from './commandsHtml';

// The Claude Commands panel. Read-only, like the context meter whose focus logic it shares.

const VIEW = 'null.claudeCommandsPanel';
const SCHEME = 'null-claude-output';
const DEBOUNCE_MS = 200;
const WATCH_SETTLE_MS = 1000;
const MAX_LISTED = 50; // per command; a build can write thousands

class CommandsPanel implements vscode.WebviewViewProvider, vscode.TextDocumentContentProvider, vscode.Disposable {
  private view: vscode.WebviewView | undefined;
  private follow: CommandFollow | undefined;
  private readonly follows = new Map<string, CommandFollow>(); // so a tab switch does not reread
  private changes: ChangeLog | undefined;
  private watchers: vscode.Disposable[] = [];
  private timer: NodeJS.Timeout | undefined;
  private html = '';
  private readonly filePaths = new Map<string, string[]>(); // command id -> absolute paths, as listed
  private readonly documents = new Map<string, string>();

  constructor(private readonly extensionUri: vscode.Uri, private readonly tracker: ContextTracker) {
    this.watch();
  }

  // Watching starts with the extension, not with the panel: earlier commands stay "unknown".
  watch(): void {
    this.watchers.forEach(d => d.dispose());
    this.watchers = [];
    const folders = (vscode.workspace.workspaceFolders ?? []).filter(f => f.uri.scheme === 'file');
    const log = folders.length ? new ChangeLog(Date.now() + WATCH_SETTLE_MS) : undefined;
    this.changes = log;
    for (const folder of folders) {
      const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, '**/*'));
      const add = (uri: vscode.Uri, deleted: boolean) => {
        if (/[\\/]\.git([\\/]|$)/.test(uri.fsPath)) return;
        log?.add(uri.fsPath, deleted, Date.now());
        this.schedule();
      };
      this.watchers.push(
        watcher,
        watcher.onDidCreate(u => add(u, false)),
        watcher.onDidChange(u => add(u, false)),
        watcher.onDidDelete(u => add(u, true)),
      );
    }
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    const lib = vscode.Uri.joinPath(this.extensionUri, 'lib');
    view.webview.options = { enableScripts: true, localResourceRoots: [lib] };
    view.onDidDispose(() => { if (this.view === view) this.view = undefined; });
    view.onDidChangeVisibility(() => this.schedule());
    view.webview.onDidReceiveMessage((m: { action?: unknown; id?: unknown; index?: unknown }) => {
      if (m?.action === 'ready') { this.html = ''; this.render(); return; }
      if (typeof m?.id !== 'string') return;
      if (m.action === 'output') void this.openOutput(m.id);
      else if (m.action === 'file' && typeof m.index === 'number') this.openFile(m.id, m.index);
    });
    const script = view.webview.asWebviewUri(vscode.Uri.joinPath(lib, 'claudeCommands.js'));
    view.webview.html = renderPage(randomBytes(16).toString('hex'), script.toString());
  }

  schedule(): void {
    if (this.timer || !this.view?.visible) return; // not reset: a busy session must still update
    this.timer = setTimeout(() => { this.timer = undefined; this.render(); }, DEBOUNCE_MS);
  }

  private render(): void {
    if (!this.view?.visible) return;
    const html = renderCommands(this.build());
    if (html === this.html) return;
    this.html = html;
    void this.view.webview.postMessage({ html });
  }

  build(): PanelView {
    const session = this.tracker.session();
    this.filePaths.clear();
    if (!session) return { state: 'noSession' };
    this.follow = followCommands(session.file, this.follows.get(session.file));
    this.follows.set(session.file, this.follow);
    const { log } = this.follow;
    if (!log.available) return { state: 'unavailable' };
    const now = Date.now();
    return { state: 'ready', title: session.title, commands: log.commands.map(c => this.toView(c, log, now)) };
  }

  private toView(c: Command, log: CommandLog, now: number): CommandView {
    let files = filesFor(c, log.commands, this.changes, now, log.edits);
    if (files.known) {
      // The watcher also reports folders; only files are listed.
      const listed: typeof files.files = [];
      let seen = 0;
      for (; seen < files.files.length && listed.length < MAX_LISTED; seen++) {
        const f = files.files[seen];
        if (files.source === 'claude' || f.deleted || !isDirectory(f.path)) listed.push(f);
      }
      const more = files.more + files.files.length - seen;
      this.filePaths.set(c.id, listed.map(f => f.path));
      files = { ...files, more, files: listed.map(f => ({ ...f, path: vscode.workspace.asRelativePath(vscode.Uri.file(f.path)) })) };
    }
    return {
      id: c.id, command: c.command, description: c.description, status: c.status,
      output: c.output, persisted: c.persistedPath !== undefined, files,
    };
  }

  provideTextDocumentContent(uri: vscode.Uri): string {
    return this.documents.get(uri.toString()) ?? 'This output is no longer held. Open it again from the Claude Commands panel.';
  }

  forget(uri: vscode.Uri): void {
    this.documents.delete(uri.toString());
  }

  private async openOutput(id: string): Promise<void> {
    const follow = this.follow;
    const command = follow?.log.commands.find(c => c.id === id);
    if (!follow || !command) return;
    let text = command.output;
    if (command.persistedPath) {
      text = readSavedOutput(command.persistedPath, path.dirname(follow.file))
        ?? `[The saved output file cannot be read or is over 20 MB; this is the part kept in the transcript.]\n${command.output}`;
    }
    const uri = vscode.Uri.from({ scheme: SCHEME, path: `/${id.replace(/[^\w-]/g, '_')}.txt` });
    this.documents.set(uri.toString(), stripAnsi(text));
    await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(uri), { preview: true });
  }

  private openFile(id: string, index: number): void {
    const file = this.filePaths.get(id)?.[index];
    if (file) void vscode.commands.executeCommand('vscode.open', vscode.Uri.file(file));
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
    this.watchers.forEach(d => d.dispose());
  }
}

function isDirectory(file: string): boolean {
  try {
    return fs.statSync(file).isDirectory();
  } catch {
    return false;
  }
}

export function registerClaudeCommandsFeature(context: vscode.ExtensionContext, tracker: ContextTracker): void {
  const panel = new CommandsPanel(context.extensionUri, tracker);
  context.subscriptions.push(
    panel,
    vscode.window.registerWebviewViewProvider(VIEW, panel),
    vscode.workspace.registerTextDocumentContentProvider(SCHEME, panel),
    vscode.workspace.onDidCloseTextDocument(d => { if (d.uri.scheme === SCHEME) panel.forget(d.uri); }),
    vscode.workspace.onDidChangeWorkspaceFolders(() => panel.watch()),
    tracker.onDidRefresh(() => panel.schedule()),
    vscode.commands.registerCommand('_null.claude.commands.snapshot', () => panel.build()),
  );
}
