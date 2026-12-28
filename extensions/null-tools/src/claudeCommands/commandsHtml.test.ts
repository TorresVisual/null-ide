'use strict';

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { CommandView, renderCommands, renderPage, shorten } from './commandsHtml';

function view(extra: Partial<CommandView> = {}): CommandView {
  return { id: 'a', command: 'ls', status: 'ok', output: 'out', persisted: false, files: { known: true, source: 'watcher', files: [], more: 0, shared: false }, ...extra };
}
const ready = (commands: CommandView[]) => renderCommands({ state: 'ready', title: 'T', commands });

test('markup in any field is shown as text', () => {
  const evil = '<img src=x onerror=alert(1)>"\'';
  const html = renderCommands({
    state: 'ready', title: evil,
    commands: [view({ command: evil, description: evil, output: evil, id: evil, files: { known: true, source: 'claude', more: 0, shared: false, files: [{ path: evil, deleted: false }] } })],
  });
  assert.ok(!html.includes('<img'), html);
  assert.ok(!html.includes('onerror=alert(1)>"'), html);
  assert.ok(html.includes('&lt;img'));
});

test('newest comes first, with status, description and output', () => {
  const html = ready([view({ id: 'old', command: 'first' }), view({ id: 'new', command: 'second', status: 'failed', description: 'Do it' })]);
  assert.ok(html.indexOf('second') < html.indexOf('first'));
  assert.match(html, /Failed/);
  assert.match(html, /Do it/);
});

test('a running command is shown in full', () => {
  const long = Array.from({ length: 500 }, (_, i) => 'line' + i).join('\n');
  const html = ready([view({ status: 'running', command: long, output: '' })]);
  assert.ok(html.includes('line250'));
  assert.match(html, /Running/);
});

test('very long output is shortened, keeps its end and offers the whole text', () => {
  const output = Array.from({ length: 500 }, (_, i) => 'row' + i).join('\n');
  const short = shorten(output);
  assert.equal(short.cut, true);
  assert.ok(short.text.includes('row0\n') && short.text.endsWith('row499') && !short.text.includes('row250'));
  assert.ok(shorten('y'.repeat(100_000)).text.length < 5000);
  assert.deepEqual(shorten('a\nb'), { text: 'a\nb', cut: false });
  assert.match(ready([view({ output })]), /data-action="output" data-id="a"/);
  assert.match(ready([view({ persisted: true })]), /data-action="output"/);
  assert.doesNotMatch(ready([view()]), /data-action="output"/);
});

test('terminal colour codes are dropped from output', () => {
  assert.equal(shorten('\u001b[31mred\u001b[0m').text, 'red');
});

test('changed files are listed to click, deleted ones are not clickable', () => {
  const html = ready([view({ files: { known: true, source: 'claude', more: 4, shared: false, files: [{ path: 'src/a.ts', deleted: false }, { path: 'b.ts', deleted: true }] } })]);
  assert.match(html, /data-action="file" data-id="a" data-index="0">src\/a\.ts</);
  assert.doesNotMatch(html, /data-index="1"/);
  assert.match(html, /b\.ts \(deleted\)/);
  assert.match(html, /4 more/);
});

test('says when changed files cannot be told', () => {
  assert.match(ready([view({ files: { known: false, reason: 'it runs in the background' } })]), /Changed files unknown: it runs in the background/);
});

test('unavailable and empty states', () => {
  assert.match(renderCommands({ state: 'unavailable' }), /unavailable/);
  assert.match(renderCommands({ state: 'noSession' }), /No Claude Code session/);
  assert.match(ready([]), /No commands/);
});

test('the page allows only its own nonce script and style', () => {
  const page = renderPage('abc', 'vscode-resource:/claudeCommands.js');
  assert.match(page, /default-src 'none'; style-src 'nonce-abc'; script-src 'nonce-abc'/);
  assert.match(page, /<script nonce="abc" src="vscode-resource:\/claudeCommands\.js">/);
});

test('says why output is missing or incomplete', () => {
  assert.match(ready([view({ status: 'background', output: '' })]), /later output is not followed/);
  assert.match(ready([view({ status: 'failed', output: 'a\n... [1234 characters truncated] ...\nb' })]), /Claude Code cut this output/);
  assert.match(ready(Array.from({ length: 50 }, (_, i) => view({ id: 'c' + i }))), /Only the last 50 commands/);
});

test('the caveat about a background command is shown with the files', () => {
  assert.match(ready([view({ files: { known: true, source: 'watcher', more: 0, shared: true, files: [{ path: 'a', deleted: false }] } })]), /background command was also running/);
});
