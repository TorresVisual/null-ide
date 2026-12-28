'use strict';

import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { processClaudeRequests, windowFolder, type ClaudeRequestHost } from './claudeRequests';

const NOW = 1_800_000_000_000;
const PROJECT = path.join(os.tmpdir(), 'project-a');

function requestDir(t: TestContext): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-requests-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function write(dir: string, content: unknown, name = 'r.json'): string {
  const file = path.join(dir, name);
  fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  return file;
}

function request(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { folder: PROJECT, prompt: '#12', created: NOW, ...overrides };
}

function window(folder: string | undefined = PROJECT) {
  const opened: string[] = [];
  const errors: string[] = [];
  const host: ClaudeRequestHost = {
    folder,
    now: () => NOW,
    open: async prompt => { opened.push(prompt); },
    showError: message => { errors.push(message); },
  };
  return { host, opened, errors };
}

test('a request for this window folder opens its prompt once and is deleted', async t => {
  const dir = requestDir(t);
  write(dir, request());
  const win = window();

  await processClaudeRequests(dir, win.host);
  await processClaudeRequests(dir, win.host);

  assert.deepStrictEqual(win.opened, ['#12']);
  assert.deepStrictEqual(fs.readdirSync(dir), []);
});

test('a request for another folder stays for that window', async t => {
  const dir = requestDir(t);
  write(dir, request());
  const other = window(path.join(os.tmpdir(), 'project-b'));
  const none = window();
  none.host.folder = undefined;

  await processClaudeRequests(dir, other.host);
  await processClaudeRequests(dir, none.host);

  assert.deepStrictEqual([...other.opened, ...none.opened], []);
  assert.deepStrictEqual(fs.readdirSync(dir), ['r.json']);
});

test('the folder matches despite a trailing separator', async t => {
  const dir = requestDir(t);
  write(dir, request({ folder: PROJECT + path.sep }));
  const win = window();

  await processClaudeRequests(dir, win.host);

  assert.deepStrictEqual(win.opened, ['#12']);
});

test('on Windows the folder matches regardless of letter case', { skip: process.platform !== 'win32' }, async t => {
  const dir = requestDir(t);
  write(dir, request({ folder: PROJECT.toUpperCase() }));
  const win = window(PROJECT.toLowerCase());

  await processClaudeRequests(dir, win.host);

  assert.deepStrictEqual(win.opened, ['#12']);
});

test('two windows with the same folder open exactly one tab per request', async t => {
  const dir = requestDir(t);
  for (let i = 0; i < 50; i++) write(dir, request({ prompt: `#${i}` }), `${i}.json`);
  const first = window();
  const second = window();

  await Promise.all([processClaudeRequests(dir, first.host), processClaudeRequests(dir, second.host)]);

  const opened = [...first.opened, ...second.opened];
  assert.strictEqual(opened.length, 50);
  assert.strictEqual(new Set(opened).size, 50);
  assert.deepStrictEqual(fs.readdirSync(dir), []);
});

test('a request older than 60 seconds is deleted unused, by any window', async t => {
  const dir = requestDir(t);
  write(dir, request({ created: NOW - 60_001 }));
  const other = window(path.join(os.tmpdir(), 'project-b'));

  await processClaudeRequests(dir, other.host);

  assert.deepStrictEqual(other.opened, []);
  assert.deepStrictEqual(fs.readdirSync(dir), []);
});

test('a request dated far in the future is deleted unused', async t => {
  const dir = requestDir(t);
  write(dir, request({ created: NOW + 60_001 }));
  const win = window();

  await processClaudeRequests(dir, win.host);

  assert.deepStrictEqual(win.opened, []);
  assert.deepStrictEqual(fs.readdirSync(dir), []);
});

test('a prompt with line breaks, control or invisible characters, or over 200 characters is deleted unused', async t => {
  const dir = requestDir(t);
  const bad = ['a\nb', 'a\rb', 'a\u2028b', 'a\u001bb', 'a\u202eb', 'a\u200bb', 'x'.repeat(201)];
  bad.forEach((prompt, i) => write(dir, request({ prompt }), `${i}.json`));
  const win = window();

  await processClaudeRequests(dir, win.host);

  assert.deepStrictEqual(win.opened, []);
  assert.deepStrictEqual(fs.readdirSync(dir), []);
});

test('a prompt of exactly 200 characters is accepted', async t => {
  const dir = requestDir(t);
  write(dir, request({ prompt: 'x'.repeat(200) }));
  const win = window();

  await processClaudeRequests(dir, win.host);

  assert.deepStrictEqual(win.opened, ['x'.repeat(200)]);
});

test('a malformed request opens nothing and is deleted only once it is old', async t => {
  const dir = requestDir(t);
  const bad = ['{ "folder":', 'null', '[]', request({ folder: 'relative' }), request({ prompt: 5 }), request({ created: 'now' })];
  const files = bad.map((content, i) => write(dir, content, `${i}.json`));
  const age = (ms: number): void => files.forEach(file => {
    if (fs.existsSync(file)) fs.utimesSync(file, new Date(NOW - ms), new Date(NOW - ms));
  });
  const win = window();

  age(1_000);
  await processClaudeRequests(dir, win.host);
  assert.strictEqual(fs.readdirSync(dir).length, bad.length, 'may still be being written');

  age(61_000);
  await processClaudeRequests(dir, win.host);
  assert.deepStrictEqual(win.opened, []);
  assert.deepStrictEqual(fs.readdirSync(dir), []);
});

test('files that are not requests are left alone, and a missing directory is fine', async t => {
  const dir = requestDir(t);
  write(dir, request(), 'r.json.tmp');
  const win = window();

  await processClaudeRequests(dir, win.host);
  await processClaudeRequests(path.join(dir, 'missing'), win.host);

  assert.deepStrictEqual(win.opened, []);
  assert.deepStrictEqual(fs.readdirSync(dir), ['r.json.tmp']);
});

test('a claim left behind by a crashed window is cleared once it is old', async t => {
  const dir = requestDir(t);
  const claim = write(dir, '', 'r.json.claim');
  fs.utimesSync(claim, new Date(NOW - 61_000), new Date(NOW - 61_000));
  const win = window();

  await processClaudeRequests(dir, win.host);

  assert.deepStrictEqual(fs.readdirSync(dir), []);
});

test('a failing Claude command is reported', async t => {
  const dir = requestDir(t);
  write(dir, request());
  const win = window();
  win.host.open = async () => { throw new Error("command 'claude-vscode.editor.open' not found"); };

  await processClaudeRequests(dir, win.host);

  assert.strictEqual(win.errors.length, 1);
  assert.match(win.errors[0], /claude-vscode\.editor\.open' not found/);
});

test('only a window with exactly one local folder and no workspace file takes requests', () => {
  const folder = (scheme: string, fsPath: string) => ({ uri: { scheme, fsPath } });
  const local = folder('file', PROJECT);

  assert.strictEqual(windowFolder(undefined, [local]), PROJECT);
  assert.strictEqual(windowFolder({}, [local]), undefined);
  assert.strictEqual(windowFolder(undefined, [local, local]), undefined);
  assert.strictEqual(windowFolder(undefined, [folder('vscode-remote', PROJECT)]), undefined);
  assert.strictEqual(windowFolder(undefined, undefined), undefined);
});

test('a file that cannot be removed does not stop the other requests', async t => {
  const dir = requestDir(t);
  const stuck = path.join(dir, '0.json.claim');
  fs.mkdirSync(stuck);
  fs.utimesSync(stuck, new Date(NOW - 61_000), new Date(NOW - 61_000));
  write(dir, request(), '1.json');
  const win = window();

  await processClaudeRequests(dir, win.host);

  assert.deepStrictEqual(win.opened, ['#12']);
});
