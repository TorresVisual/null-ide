'use strict';

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { matchSession } from './claudeContext';
import { listSessions, advance, issueOf, SessionCache } from './transcriptReader';

function tmp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ctx-reader-'));
}
function jsonl(records: unknown[]): string {
  return records.map(r => JSON.stringify(r)).join('\n') + '\n';
}
function write(dir: string, id: string, records: unknown[], mtimeMs = 1_700_000_000_000): string {
  const file = path.join(dir, id + '.jsonl');
  fs.writeFileSync(file, jsonl(records));
  fs.utimesSync(file, mtimeMs / 1000, mtimeMs / 1000);
  return file;
}
function reply(tokens: number, extra: object = {}): unknown {
  return { type: 'assistant', sessionId: 's', message: { id: 'm' + tokens, model: 'claude-sonnet-5-5', usage: { input_tokens: tokens, output_tokens: 0 } }, ...extra };
}

test('listSessions returns title (custom over ai) and mtime, skips non-jsonl and unreadable files', () => {
  const dir = tmp();
  write(dir, 'a', [{ type: 'ai-title', aiTitle: 'Generated' }, { type: 'custom-title', customTitle: 'Renamed' }], 5000);
  write(dir, 'b', [{ type: 'user' }], 9000);
  fs.writeFileSync(path.join(dir, 'notes.txt'), 'x');
  fs.mkdirSync(path.join(dir, 'dir.jsonl'));
  const sessions = listSessions(dir, new Map());
  assert.deepEqual(sessions.map(s => [s.sessionId, s.title, s.mtimeMs]).sort(), [['a', 'Renamed', 5000], ['b', undefined, 9000]]);
});

test('listSessions finds a title that is older than the last 64 KB', () => {
  const dir = tmp();
  write(dir, 'a', [{ type: 'ai-title', aiTitle: 'Early' }, { type: 'user', text: 'x'.repeat(200_000) }]);
  assert.equal(listSessions(dir, new Map())[0].title, 'Early');
});

test('listSessions reuses cache entries whose mtime and size are unchanged', () => {
  const dir = tmp();
  const file = write(dir, 'a', [{ type: 'ai-title', aiTitle: 'AAAA' }]);
  const cache: SessionCache = new Map();
  assert.equal(listSessions(dir, cache)[0].title, 'AAAA');
  write(dir, 'a', [{ type: 'ai-title', aiTitle: 'BBBB' }]); // same size, same mtime
  assert.equal(fs.statSync(file).size, cache.get(file)!.size);
  assert.equal(listSessions(dir, cache)[0].title, 'AAAA');
});

test('listSessions returns [] for a missing directory', () => {
  assert.deepEqual(listSessions(path.join(os.tmpdir(), 'ctx-does-not-exist-xyz'), new Map()), []);
});

test('advance reads the tail of a large file and finds the last usage', () => {
  const dir = tmp();
  const file = write(dir, 'a', [reply(1234), { type: 'user', text: 'x'.repeat(600_000) }]);
  assert.equal(advance(file, undefined).usage?.tokens, 1234);
});

test('advance reports no usage for a transcript without an assistant reply', () => {
  const dir = tmp();
  const file = write(dir, 'a', [{ type: 'user', text: 'hi' }]);
  const st = advance(file, undefined);
  assert.equal(st.usage, undefined);
  assert.equal(st.offset, fs.statSync(file).size);
});

test('advance reads only appended lines', () => {
  const dir = tmp();
  const file = write(dir, 'a', [reply(10)]);
  const first = advance(file, undefined);
  fs.appendFileSync(file, jsonl([reply(20), { type: 'ai-title', aiTitle: 'T' }]));
  const next = advance(file, first);
  assert.equal(next.usage?.tokens, 20);
  assert.equal(next.title, 'T');
  assert.equal(next.offset, fs.statSync(file).size);
});

test('advance leaves a partial last line unconsumed', () => {
  const dir = tmp();
  const file = write(dir, 'a', [reply(10)]);
  const first = advance(file, undefined);
  const line = JSON.stringify(reply(20));
  fs.appendFileSync(file, line.slice(0, 15));
  const partial = advance(file, first);
  assert.equal(partial.offset, first.offset);
  assert.equal(partial.usage?.tokens, 10);
  fs.appendFileSync(file, line.slice(15) + '\n');
  assert.equal(advance(file, partial).usage?.tokens, 20);
});

test('advance restarts when the file shrank', () => {
  const dir = tmp();
  const file = write(dir, 'a', [reply(10), reply(11), reply(12)]);
  const first = advance(file, undefined);
  write(dir, 'a', [reply(99)]);
  assert.equal(advance(file, first).usage?.tokens, 99);
});

test('advance does not throw for a missing file', () => {
  const st = advance(path.join(os.tmpdir(), 'ctx-nope-xyz.jsonl'), undefined);
  assert.equal(st.usage, undefined);
  assert.equal(st.offset, 0);
});

test('an untitled session is found by the latest prompt its tab is named after', () => {
  const dir = tmp();
  write(dir, 'untitled', [{ type: 'last-prompt', lastPrompt: '#205' }, { type: 'last-prompt', lastPrompt: 'it does not tell me which chat it was' }], 1000);
  write(dir, 'newer', [{ type: 'ai-title', aiTitle: 'Something else' }, { type: 'last-prompt', lastPrompt: 'go on' }], 9000);
  const sessions = listSessions(dir, new Map());
  assert.equal(matchSession('it does not tell me whic…', sessions)?.sessionId, 'untitled');
  assert.equal(matchSession('go on', sessions), undefined); // a titled tab never carries its prompt
});

test('issueOf takes the issue from the latest prompt of the owner that names one', () => {
  const user = (content: unknown, extra = {}) => ({ type: 'user', message: { role: 'user', content }, ...extra });
  const dir = tmp();
  const file = write(dir, 'a', [
    user([{ type: 'text', text: '#206' }], { origin: { kind: 'human' } }),
    user('skill text about #1', { isMeta: true }),
    user([{ type: 'tool_result', content: 'closed #999' }]),
    user('task finished for #7', { origin: { kind: 'task-notification' } }),
    user('subagent on #8', { isSidechain: true }),
    user('it still fails, see the colour #fff and a&#39;s'),
  ]);
  assert.equal(issueOf(file), 206);
  assert.equal(issueOf(write(dir, 'b', [user('work on #12'), user('now do #15 please')])), 15);
  assert.equal(issueOf(write(dir, 'c', [user('no number here')])), undefined);
  assert.equal(issueOf(path.join(dir, 'missing.jsonl')), undefined);
});
