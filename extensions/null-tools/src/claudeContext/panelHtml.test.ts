'use strict';

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { buildModel, ContextModel } from './claudeContext';
import { renderPanelHtml } from './panelHtml';

const SETTINGS = { windowSize: 'auto' as const, warnTokens: 150_000, highTokens: 300_000 };
function model(tokens: number, title = 'T'): ContextModel {
  return buildModel({ sessionId: 's', model: 'claude-sonnet-5-5', tokens }, title, SETTINGS)!;
}

test('panel html has no script and a strict CSP', () => {
  const html = renderPanelHtml(model(100_200), 300_000, 'abc123');
  assert.ok(!html.includes('<script'));
  assert.ok(html.includes("default-src 'none'"));
  assert.ok(html.includes("style-src 'nonce-abc123'"));
  assert.ok(!html.includes('script-src'));
  assert.ok(html.includes('<style nonce="abc123">'));
});

test('panel html escapes the session title', () => {
  const html = renderPanelHtml(model(10, '<b>x</b>'), 300_000, 'n');
  assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;'));
  assert.ok(!html.includes('<b>x</b>'));
});

test('panel html places the high marker and the fill from the model', () => {
  const html = renderPanelHtml(model(100_200), 300_000, 'n');
  assert.ok(html.includes('left:30%'));
  assert.ok(html.includes('width:10%'));
  assert.ok(html.includes('100.2k / 1.0M (10%)'));
});

test('panel html shows a dash when usage is unknown', () => {
  const html = renderPanelHtml(undefined, 300_000, 'n');
  assert.ok(html.includes('—'));
  assert.ok(html.includes('class="unknown"'));
});

test('panel html carries the bucket as the root class', () => {
  assert.ok(renderPanelHtml(model(10), 300_000, 'n').includes('class="ok"'));
  assert.ok(renderPanelHtml(model(200_000), 300_000, 'n').includes('class="warn"'));
  assert.ok(renderPanelHtml(model(400_000), 300_000, 'n').includes('class="high"'));
});
