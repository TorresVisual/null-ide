'use strict';

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  readUsage, latestTitle, windowFor, bucket, formatTokens, formatContext, barGlyphs,
  buildModel, matchSession, iconKey, ContextSettings, SessionInfo,
} from './claudeContext';

function assistant(opts: { id?: string; model?: string; side?: boolean; usage?: Record<string, number> } = {}): unknown {
  return {
    type: 'assistant',
    sessionId: 's1',
    isSidechain: opts.side ?? false,
    message: {
      id: opts.id ?? 'm' + Math.random(),
      model: opts.model ?? 'claude-sonnet-5-5',
      usage: opts.usage ?? { input_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 0 },
    },
  };
}
const SETTINGS: ContextSettings = { windowSize: 'auto', warnTokens: 150_000, highTokens: 300_000 };

test('readUsage sums input, cache and output tokens of the last assistant record', () => {
  const u = readUsage([
    assistant({ usage: { input_tokens: 1, output_tokens: 1 } }),
    assistant({ usage: { input_tokens: 4, cache_creation_input_tokens: 4733, cache_read_input_tokens: 47392, output_tokens: 857 } }),
  ]);
  assert.equal(u?.tokens, 52986);
  assert.equal(u?.model, 'claude-sonnet-5-5');
  assert.equal(u?.sessionId, 's1');
});

test('readUsage ignores sidechain and synthetic records', () => {
  const u = readUsage([
    assistant({ usage: { input_tokens: 1000 } }),
    assistant({ model: '<synthetic>', usage: { input_tokens: 0, output_tokens: 0 } }),
    assistant({ side: true, usage: { input_tokens: 99 } }),
  ]);
  assert.equal(u?.tokens, 1000);
});

test('readUsage uses the last record of a streamed message', () => {
  const u = readUsage([
    assistant({ id: 'x', usage: { input_tokens: 10, output_tokens: 1 } }),
    assistant({ id: 'x', usage: { input_tokens: 10, output_tokens: 857 } }),
  ]);
  assert.equal(u?.tokens, 867);
});

test('readUsage is unknown after a compact boundary', () => {
  const real = assistant({ usage: { input_tokens: 500 } });
  assert.equal(readUsage([real, { type: 'system', subtype: 'compact_boundary' }]), undefined);
  assert.equal(readUsage([real, { type: 'system', subtype: 'compact_boundary' }, assistant({ usage: { input_tokens: 7 } })])?.tokens, 7);
});

test('readUsage continues from previous', () => {
  const prev = { sessionId: 's', model: 'm', tokens: 42 };
  assert.equal(readUsage([], prev), prev);
  assert.equal(readUsage([{ type: 'user' }], prev), prev);
});

test('latestTitle prefers the last custom-title, falls back to ai-title', () => {
  assert.equal(latestTitle([
    { type: 'ai-title', aiTitle: 'A' }, { type: 'custom-title', customTitle: 'C' }, { type: 'ai-title', aiTitle: 'B' },
  ]), 'C');
  assert.equal(latestTitle([{ type: 'ai-title', aiTitle: 'A' }, { type: 'ai-title', aiTitle: 'B' }]), 'B');
  assert.equal(latestTitle([{ type: 'user' }]), undefined);
  assert.equal(latestTitle([{ type: 'user' }], 'old'), 'old');
});

test('windowFor', () => {
  for (const m of ['claude-sonnet-5-5', 'claude-opus-5', 'claude-opus-5-5', 'claude-haiku-5-5']) {
    assert.equal(windowFor(m, 10, 'auto'), 1_000_000, m);
  }
  assert.equal(windowFor('claude-3-5-sonnet-20241022', 10, 'auto'), 200_000);
  assert.equal(windowFor('x', 10, 'auto'), 200_000);
  assert.equal(windowFor('x', 250_000, 'auto'), 1_000_000);
  assert.equal(windowFor('claude-sonnet-5-5', 10, 500000), 500000);
});

test('bucket thresholds', () => {
  assert.equal(bucket(149_999, 150_000, 300_000), 'ok');
  assert.equal(bucket(150_000, 150_000, 300_000), 'warn');
  assert.equal(bucket(299_999, 150_000, 300_000), 'warn');
  assert.equal(bucket(300_000, 150_000, 300_000), 'high');
});

test('formatTokens', () => {
  assert.equal(formatTokens(812), '812');
  assert.equal(formatTokens(46_300), '46.3k');
  assert.equal(formatTokens(200_000), '200k');
  assert.equal(formatTokens(1_000_000), '1.0M');
});

test('formatContext', () => {
  const m = buildModel({ sessionId: 's', model: 'claude-sonnet-5-5', tokens: 100_200 }, 'T', SETTINGS);
  assert.equal(formatContext(m), '100.2k / 1.0M (10%)');
  assert.equal(formatContext(undefined), '—');
});

test('barGlyphs', () => {
  assert.equal(barGlyphs(10), '▰▱▱▱▱▱▱▱▱▱');
  assert.equal(barGlyphs(0), '▱'.repeat(10));
  assert.equal(barGlyphs(100), '▰'.repeat(10));
  assert.equal(barGlyphs(150), '▰'.repeat(10));
});

test('buildModel returns undefined for unknown usage and clamps pct', () => {
  assert.equal(buildModel(undefined, 'T', SETTINGS), undefined);
  const m = buildModel({ sessionId: 's', model: 'x', tokens: 5 }, 'T', { ...SETTINGS, windowSize: 1 });
  assert.equal(m?.pct, 100);
  assert.equal(m?.bucket, 'ok');
});

function sess(title: string | undefined, mtimeMs = 1): SessionInfo {
  return { sessionId: title ?? 'untitled' + mtimeMs, file: 'f', title, mtimeMs };
}

test('matchSession by equality for short titles', () => {
  const a = sess('Null-database');
  assert.equal(matchSession('Null-database', [sess('Other'), a]), a);
  const b = sess('x'.repeat(25));
  assert.equal(matchSession('x'.repeat(25), [b]), b);
});

test('matchSession matches an ellipsis label to a longer title only', () => {
  const long = sess('Null accounts causing recurring issue');
  assert.equal(matchSession('Null accounts causing re…', [long]), long);
  const equalLength = sess('Null accounts causing re');
  assert.equal(matchSession('Null accounts causing re…', [equalLength]), undefined);
});

test('matchSession matches untitled sessions with Claude Code', () => {
  const u = sess(undefined);
  assert.equal(matchSession('Claude Code', [sess('Other'), u]), u);
});

test('matchSession ties go to the newest, no match is undefined', () => {
  const old = sess('Same', 1), fresh = sess('Same', 9);
  assert.equal(matchSession('Same', [fresh, old]), fresh);
  assert.equal(matchSession('Nope', [old]), undefined);
});

test('matchSession matches a title whose 24th unit splits an emoji', () => {
  const title = 'a'.repeat(23) + '😀' + 'tail';
  const label = title.substring(0, 24) + '…';
  const s = sess(title);
  assert.equal(matchSession(label, [s]), s);
});

test('iconKey pairs the bucket with the ring fill in quarters', () => {
  const m = (pct: number, b: 'ok' | 'warn' | 'high') => ({ title: '', tokens: 0, window: 0, pct, bucket: b, model: '' });
  assert.equal(iconKey(undefined), 'unknown');
  assert.equal(iconKey(m(0, 'ok')), 'ok.0');
  assert.equal(iconKey(m(12, 'ok')), 'ok.0');
  assert.equal(iconKey(m(13, 'ok')), 'ok.1');
  assert.equal(iconKey(m(50, 'warn')), 'warn.2');
  assert.equal(iconKey(m(88, 'high')), 'high.4');
  assert.equal(iconKey(m(100, 'high')), 'high.4');
});
