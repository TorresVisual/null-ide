'use strict';

import { esc } from '../claudeContext/panelHtml';
import { FilesResult } from './changes';
import { CommandStatus, MAX_COMMANDS } from './commandLog';

// Pure HTML of the commands panel. Every transcript string goes through esc().

export interface CommandView {
  id: string;
  command: string;
  description?: string;
  status: CommandStatus;
  output: string;
  persisted: boolean; // Claude Code saved the whole output to a file
  files: FilesResult; // paths already made short for display
}
export type PanelView =
  | { state: 'noSession' }
  | { state: 'unavailable' }
  | { state: 'ready'; title: string; commands: CommandView[] }; // oldest first

const HEAD_LINES = 8;
const TAIL_LINES = 22;
const EDGE_CHARS = 2000;

const STATUS: Record<CommandStatus, string> = {
  running: 'Running', ok: 'Done', failed: 'Failed', background: 'In background', noResult: 'No result',
};

export function stripAnsi(text: string): string {
  return text.replace(/\u001b\[[0-9;?]*[ -\/]*[@-~]/g, '');
}

// Keeps the start and, mostly, the end: errors and summaries come last.
export function shorten(output: string): { text: string; cut: boolean } {
  let text = stripAnsi(output).replace(/\n+$/, '');
  let cut = false;
  const lines = text.split('\n');
  if (lines.length > HEAD_LINES + TAIL_LINES) {
    text = [...lines.slice(0, HEAD_LINES), `… ${lines.length - HEAD_LINES - TAIL_LINES} lines left out …`, ...lines.slice(-TAIL_LINES)].join('\n');
    cut = true;
  }
  if (text.length > 2 * EDGE_CHARS) {
    text = `${text.slice(0, EDGE_CHARS)}\n… shortened …\n${text.slice(-EDGE_CHARS)}`;
    cut = true;
  }
  return { text, cut };
}

function filesHtml(id: string, result: FilesResult, running: boolean): string {
  if (!result.known) return `<div class="note">Changed files unknown: ${esc(result.reason)}</div>`;
  if (!result.files.length) return running ? '' : '<div class="note">No changes seen in the workspace</div>';
  const items = result.files.map((f, i) => f.deleted
    ? `<li class="note">${esc(f.path)} (deleted)</li>`
    : `<li><button type="button" data-action="file" data-id="${esc(id)}" data-index="${i}">${esc(f.path)}</button></li>`);
  if (result.more > 0) items.push(`<li class="note">and ${result.more} more</li>`);
  return `<div class="files"><span class="note">Changed while it ran${result.shared ? ' (a background command was also running)' : ''}</span><ul>${items.join('')}</ul></div>`;
}

function commandHtml(c: CommandView): string {
  const output = shorten(c.output);
  const missing = c.status === 'running' ? ''
    : c.status === 'background' ? '<div class="note">Runs in the background; its later output is not followed</div>'
      : '<div class="note">No output</div>';
  const cutBefore = !c.persisted && /\[\d+ (characters|lines) truncated\]/.test(c.output);
  return `<article class="${c.status}" data-id="${esc(c.id)}">
<header><span class="status">${STATUS[c.status]}</span><span class="description">${esc(c.description ?? '')}</span></header>
<pre class="command">${esc(c.command)}</pre>
${output.text ? `<pre class="output">${esc(output.text)}</pre>` : missing}
${cutBefore ? '<div class="note">Claude Code cut this output; the rest is not in the transcript</div>' : ''}
${output.cut || c.persisted ? `<button type="button" data-action="output" data-id="${esc(c.id)}">Open all output</button>` : ''}
${filesHtml(c.id, c.files, c.status === 'running')}
</article>`;
}

export function renderCommands(view: PanelView): string {
  if (view.state === 'noSession') return '<p class="note">No Claude Code session for this folder yet.</p>';
  if (view.state === 'unavailable') return '<p class="note">Commands unavailable: the transcript format is not one this version knows.</p>';
  const head = `<h1>${esc(view.title)}</h1>`;
  if (!view.commands.length) return `${head}<p class="note">No commands in this session yet.</p>`;
  const older = view.commands.length >= MAX_COMMANDS ? `<p class="note">Only the last ${MAX_COMMANDS} commands are kept.</p>` : '';
  return head + [...view.commands].reverse().map(commandHtml).join('\n') + older;
}

const STYLE = `
body{font-family:var(--vscode-font-family);font-size:var(--vscode-font-size);color:var(--vscode-foreground);padding:0 12px 12px}
h1{font-size:1em;font-weight:600;margin:8px 0}
article{border-top:1px solid var(--vscode-panel-border,#8884);padding:8px 0}
header{display:flex;gap:8px;align-items:baseline}
.status{font-weight:600}
.running .status{color:var(--vscode-charts-blue)}
.ok .status{color:var(--vscode-charts-green)}
.failed .status{color:var(--vscode-errorForeground)}
.background .status,.noResult .status{color:var(--vscode-descriptionForeground)}
.note{color:var(--vscode-descriptionForeground);margin:4px 0}
pre{font-family:var(--vscode-editor-font-family,monospace);font-size:var(--vscode-editor-font-size);white-space:pre-wrap;overflow-wrap:anywhere;margin:4px 0}
.command{background:var(--vscode-textCodeBlock-background,#8882);border:1px solid var(--vscode-panel-border,#8884);padding:4px 8px;border-radius:3px}
.output{padding:0 8px}
button{font:inherit;background:none;border:0;padding:1px 0;color:var(--vscode-textLink-foreground);cursor:pointer;text-align:left}
button:hover{color:var(--vscode-textLink-activeForeground);text-decoration:underline}
button:focus-visible{outline:1px solid var(--vscode-focusBorder)}
ul{list-style:none;margin:2px 0;padding:0 8px}
`;

// The page is loaded once; src/webview/claudeCommands.ts swaps in what renderCommands() sends,
// so the scroll position survives an update.
export function renderPage(nonce: string, scriptUri: string): string {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'">
<style nonce="${nonce}">${STYLE}</style></head>
<body><main aria-live="polite"><p class="note">Loading…</p></main>
<script nonce="${nonce}" src="${esc(scriptUri)}"></script></body></html>`;
}
