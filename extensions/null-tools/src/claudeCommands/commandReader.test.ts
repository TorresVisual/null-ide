'use strict';

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { followCommands, readSavedOutput } from './commandReader';

function tmp(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'cmd-reader-'));
}
const line = (r: unknown) => JSON.stringify(r) + '\n';
const use = (id: string) => ({ type: 'assistant', timestamp: '2026-01-01T00:00:00Z', message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command: id } }] } });
const done = (id: string) => ({ type: 'user', timestamp: '2026-01-01T00:00:01Z', message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] } });

test('follows a growing transcript, waiting for a half-written line', () => {
  const file = path.join(tmp(), 's.jsonl');
  fs.writeFileSync(file, line(use('a')));
  let state = followCommands(file);
  assert.deepEqual(state.log.commands.map(c => c.status), ['running']);
  const rest = line(done('a'));
  fs.appendFileSync(file, rest.slice(0, 20));
  state = followCommands(file, state);
  assert.equal(state.log.commands[0].status, 'running');
  fs.appendFileSync(file, rest.slice(20));
  state = followCommands(file, state);
  assert.equal(state.log.commands[0].status, 'ok');
});

test('reads further back than one window when the commands are early', () => {
  const file = path.join(tmp(), 's.jsonl');
  fs.writeFileSync(file, line(use('a')) + line(done('a')) + line({ type: 'attachment', text: 'x'.repeat(2_000_000) }));
  assert.deepEqual(followCommands(file).log.commands.map(c => c.id), ['a']);
});

test('lines that are not JSON make it unavailable, a missing file is just empty', () => {
  const file = path.join(tmp(), 's.jsonl');
  fs.writeFileSync(file, 'not json\nat all\n');
  assert.equal(followCommands(file).log.available, false);
  assert.deepEqual(followCommands(file + '.gone').log, { available: true, commands: [], edits: [] });
});

test('saved output is read only from inside the project transcripts', () => {
  const dir = tmp();
  const inside = path.join(dir, 's', 'tool-results', 'a.txt');
  fs.mkdirSync(path.dirname(inside), { recursive: true });
  fs.writeFileSync(inside, 'whole');
  const outside = path.join(tmp(), 'secret.txt');
  fs.writeFileSync(outside, 'secret');
  assert.equal(readSavedOutput(inside, dir), 'whole');
  assert.equal(readSavedOutput(outside, dir), undefined);
  assert.equal(readSavedOutput(path.join(dir, '..', path.basename(path.dirname(outside)), 'secret.txt'), dir), undefined);
  assert.equal(readSavedOutput(path.join(dir, 'missing.txt'), dir), undefined);
});

test('one bad line appended to a known transcript is skipped', () => {
  const file = path.join(tmp(), 's.jsonl');
  fs.writeFileSync(file, line(use('a')));
  const first = followCommands(file);
  fs.appendFileSync(file, 'truncated{\n');
  assert.equal(followCommands(file, first).log.available, true);
});
