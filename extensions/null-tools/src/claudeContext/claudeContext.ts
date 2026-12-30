'use strict';

// Pure core of the Claude context meter: no `vscode`, no fs.
// Design: docs/specs/claude-context-design.md

export interface ContextUsage { sessionId: string; model: string; tokens: number }
export type Bucket = 'ok' | 'warn' | 'high';
export interface ContextSettings { windowSize: 'auto' | number; warnTokens: number; highTokens: number }
export interface ContextModel { title: string; tokens: number; window: number; pct: number; bucket: Bucket; model: string }
export interface SessionInfo { sessionId: string; file: string; title?: string; prompt?: string; mtimeMs: number }

const UNTITLED_LABEL = 'Claude Code';

function asRecord(x: unknown): Record<string, any> | undefined {
  return x && typeof x === 'object' ? (x as Record<string, any>) : undefined;
}

// Context in use = the last real assistant reply's input + cache + output tokens
// (the output becomes part of the next request). A streamed message can span several
// records, so later records simply overwrite earlier ones.
export function readUsage(records: unknown[], previous?: ContextUsage): ContextUsage | undefined {
  let current = previous;
  for (const raw of records) {
    const r = asRecord(raw);
    if (!r) continue;
    if (r.type === 'system' && r.subtype === 'compact_boundary') {
      current = undefined;
      continue;
    }
    if (r.type !== 'assistant' || r.isSidechain === true) continue;
    const msg = asRecord(r.message);
    const usage = asRecord(msg?.usage);
    if (!msg || !usage || msg.model === '<synthetic>') continue;
    const n = (k: string): number => (typeof usage[k] === 'number' ? usage[k] : 0);
    current = {
      sessionId: typeof r.sessionId === 'string' ? r.sessionId : '',
      model: typeof msg.model === 'string' ? msg.model : '',
      tokens: n('input_tokens') + n('cache_creation_input_tokens') + n('cache_read_input_tokens') + n('output_tokens'),
    };
  }
  return current;
}

// A rename (custom-title) wins over the generated ai-title; the last record of each kind counts.
export function latestTitle(records: unknown[], previous?: string): string | undefined {
  let custom: string | undefined;
  let ai: string | undefined;
  for (const raw of records) {
    const r = asRecord(raw);
    if (r?.type === 'custom-title' && typeof r.customTitle === 'string') custom = r.customTitle;
    else if (r?.type === 'ai-title' && typeof r.aiTitle === 'string') ai = r.aiTitle;
  }
  return custom ?? ai ?? previous;
}

// The transcript has no window field; the Claude 5 family is 1M, anything else 200k, and
// observed usage above the window proves a larger one.
export function windowFor(model: string, observedTokens: number, setting: 'auto' | number): number {
  if (typeof setting === 'number') return setting;
  const base = /^claude-[a-z]+-5(-\d+)?$/.test(model) ? 1_000_000 : 200_000;
  return observedTokens > base ? 1_000_000 : base;
}

export function bucket(tokens: number, warn: number, high: number): Bucket {
  return tokens < warn ? 'ok' : tokens < high ? 'warn' : 'high';
}

export function formatTokens(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return (n / 1_000_000).toFixed(1) + 'M';
}

export function barGlyphs(pct: number): string {
  const filled = Math.max(0, Math.min(10, Math.round(pct / 10)));
  return '▰'.repeat(filled) + '▱'.repeat(10 - filled);
}

export function buildModel(usage: ContextUsage | undefined, title: string, s: ContextSettings): ContextModel | undefined {
  if (!usage) return undefined;
  const window = windowFor(usage.model, usage.tokens, s.windowSize);
  const pct = Math.min(100, Math.round((usage.tokens / window) * 100));
  return { title, tokens: usage.tokens, window, pct, bucket: bucket(usage.tokens, s.warnTokens, s.highTokens), model: usage.model };
}

// Toolbar icon id: colour bucket plus the ring fill in quarters (0..4), e.g. `warn.2`.
export function iconKey(m: ContextModel | undefined): string {
  return m ? `${m.bucket}.${Math.max(0, Math.min(4, Math.round(m.pct / 25)))}` : 'unknown';
}

export function formatContext(m: ContextModel | undefined): string {
  return m ? `${formatTokens(m.tokens)} / ${formatTokens(m.window)} (${m.pct}%)` : '—';
}

// The tab label Claude Code builds from a session title (read from extension 2.1.314).
// Built the same way here, so surrogate pairs split at unit 24 match by construction.
function tabLabel(title: string | undefined): string {
  const t = title?.trim();
  if (!t) return UNTITLED_LABEL;
  return t.length > 25 ? t.substring(0, 24) + '…' : t;
}

// Claude Code names a tab without a title after the latest prompt.
export function latestPrompt(records: unknown[]): string | undefined {
  let prompt: string | undefined;
  for (const raw of records) {
    const r = asRecord(raw);
    if (r?.type === 'last-prompt' && typeof r.lastPrompt === 'string') prompt = r.lastPrompt;
  }
  return prompt;
}

// The issue the owner last named in a prompt of their own, as "#12".
export function latestIssue(records: unknown[]): number | undefined {
  let issue: number | undefined;
  for (const raw of records) {
    const r = asRecord(raw);
    if (r?.type !== 'user' || r.isMeta === true || r.isSidechain === true) continue;
    const origin = asRecord(r.origin)?.kind;
    if (origin !== undefined && origin !== 'human') continue;
    const content = asRecord(r.message)?.content;
    const blocks: unknown[] = Array.isArray(content) ? content : [{ type: 'text', text: content }];
    for (const block of blocks) {
      const b = asRecord(block);
      if (b?.type !== 'text' || typeof b.text !== 'string') continue;
      for (const m of b.text.matchAll(/(?<![\w&#])#(\d{1,6})(?!\w)/g)) issue = Number(m[1]);
    }
  }
  return issue;
}

export function matchSession(label: string, sessions: SessionInfo[]): SessionInfo | undefined {
  let best: SessionInfo | undefined;
  for (const s of sessions) {
    if (tabLabel(s.title ?? s.prompt) === label && (!best || s.mtimeMs > best.mtimeMs)) best = s;
  }
  return best;
}
