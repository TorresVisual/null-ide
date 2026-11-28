'use strict';

import * as vscode from 'vscode';
import { randomBytes } from 'crypto';
import { ContextTracker } from './claudeContextIntegration';
import { renderPanelHtml } from './panelHtml';

class ContextPanel implements vscode.WebviewViewProvider {
  private view: vscode.WebviewView | undefined;

  constructor(private readonly tracker: ContextTracker) {}

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    view.webview.options = { enableScripts: false };
    view.onDidDispose(() => { if (this.view === view) this.view = undefined; });
    view.onDidChangeVisibility(() => this.render());
    this.render();
  }

  render(): void {
    if (!this.view) return;
    const nonce = randomBytes(16).toString('hex'); // fresh per document
    this.view.webview.html = renderPanelHtml(this.tracker.current(), this.tracker.settings().highTokens, nonce);
  }
}

export function registerContextPanel(context: vscode.ExtensionContext, tracker: ContextTracker): void {
  const panel = new ContextPanel(tracker);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('null.claudeContextPanel', panel),
    tracker.onDidChange(() => panel.render()),
  );
}
