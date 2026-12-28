'use strict';

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { emptyLog, readCommands } from './commandLog';

const at = (s: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, s)).toISOString();

function use(id: string, command: string, s: number, extra: object = {}, name = 'Bash'): unknown {
  return { type: 'assistant', timestamp: at(s), message: { content: [{ type: 'tool_use', id, name, input: { command, ...extra } }] } };
}
function result(id: string, s: number, content: unknown, extra: { is_error?: boolean; tur?: unknown } = {}): unknown {
  return {
    type: 'user', timestamp: at(s), toolUseResult: extra.tur,
    message: { content: [{ type: 'tool_result', tool_use_id: id, content, is_error: extra.is_error }] },
  };
}

test('a command without a result is running, with its full text and description', () => {
  const long = 'echo ' + 'x'.repeat(5000) + '\nsecond line';
  const log = readCommands([use('a', long, 1, { description: 'Print x' })]);
  assert.equal(log.available, true);
  assert.deepEqual(log.commands, [{ id: 'a', command: long, description: 'Print x', startedAt: Date.parse(at(1)), status: 'running', output: '' }]);
});

test('results give output, failure and end time, also across appended reads', () => {
  let log = readCommands([use('a', 'ls', 1), use('b', 'false', 2, {}, 'PowerShell')]);
  log = readCommands([
    result('a', 3, 'seen by Claude', { tur: { stdout: 'out', stderr: 'warn' } }),
    result('b', 4, 'Exit code 1\nboom', { is_error: true, tur: 'Error: Exit code 1' }),
  ], log);
  assert.deepEqual(log.commands.map(c => [c.id, c.status, c.output, c.endedAt]), [
    ['a', 'ok', 'out\nwarn', Date.parse(at(3))],
    ['b', 'failed', 'Exit code 1\nboom', Date.parse(at(4))],
  ]);
});

test('text blocks are used when there is no structured result', () => {
  const log = readCommands([use('a', 'ls', 1), result('a', 2, [{ type: 'text', text: 'one' }, { type: 'text', text: 'two' }])]);
  assert.equal(log.commands[0].output, 'one\ntwo');
});

test('a background command is marked, and a saved long output keeps its path', () => {
  const log = readCommands([
    use('a', 'serve', 1, { run_in_background: true }), result('a', 2, 'started', { tur: { stdout: '', stderr: '', backgroundTaskId: 'x' } }),
    use('b', 'big', 3), result('b', 4, 'preview', { tur: { stdout: 'head', stderr: '', persistedOutputPath: '/p/tool-results/b.txt' } }),
  ]);
  assert.equal(log.commands[0].status, 'background');
  assert.equal(log.commands[1].persistedPath, '/p/tool-results/b.txt');
});

test('the files Claude Code reports for a command are kept', () => {
  const diff = { files: [{ filePath: '/w/a' }], changedFiles: ['/w/a'], createdFiles: ['/w/b'], deletedFiles: ['/w/c'], moreFiles: 2 };
  const log = readCommands([
    use('a', 'x', 1), result('a', 2, '', { tur: { stdout: '', stderr: '', bashEditDiff: diff } }),
    use('b', 'y', 3), result('b', 4, '', { tur: { stdout: '', stderr: '', bashEditDiff: { files: [], moreFiles: 0, unavailable: true } } }),
  ]);
  assert.deepEqual(log.commands[0].claudeFiles, { files: ['/w/a', '/w/b'], deleted: ['/w/c'], more: 2 });
  assert.equal(log.commands[1].claudeFiles, undefined);
});

test('a command that never got a result stops counting as running at the next prompt', () => {
  const prompt = { type: 'user', timestamp: at(5), message: { content: 'next question' } };
  const meta = { type: 'user', isMeta: true, timestamp: at(4), message: { content: 'note' } };
  let log = readCommands([use('a', 'sleep 99', 1), meta]);
  assert.equal(log.commands[0].status, 'running');
  log = readCommands([prompt], log);
  assert.equal(log.commands[0].status, 'noResult');
});

test('other tools, subagent records and unrelated record types are ignored', () => {
  const log = readCommands([
    use('r', 'x', 1, {}, 'Read'),
    { ...(use('s', 'sub', 2) as object), isSidechain: true },
    { type: 'something-new', payload: 1 },
  ]);
  assert.equal(log.available, true);
  assert.deepEqual(log.commands, []);
});

test('only the last 50 commands are kept', () => {
  const log = readCommands(Array.from({ length: 60 }, (_, i) => use('c' + i, 'n' + i, 1)));
  assert.equal(log.commands.length, 50);
  assert.equal(log.commands[0].id, 'c10');
});

test('an unknown format is unavailable, and stays so', () => {
  const broken: unknown[] = [
    { type: 'assistant', timestamp: at(1), message: { text: 'no content' } },
    { type: 'assistant', timestamp: at(1), message: { content: [{ type: 'tool_use', id: 'a', name: 'Bash', input: { cmd: 'ls' } }] } },
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'a', name: 'Bash', input: { command: 'ls' } }] } },
  ];
  for (const record of broken) {
    const log = readCommands([record]);
    assert.equal(log.available, false, JSON.stringify(record));
    assert.equal(readCommands([use('z', 'ls', 1)], log).available, false);
  }
  assert.equal(readCommands([use('a', 'ls', 1), result('a', 2, { nested: true })]).available, false);
  assert.equal(readCommands([{ kind: 'no type at all' }]).available, false);
  assert.equal(readCommands([], emptyLog()).available, true);
});

test("the files Claude's own edit tools touched are noted with their time", () => {
  const edit = (name: string, input: object) => ({ type: 'assistant', timestamp: at(3), message: { content: [{ type: 'tool_use', id: name, name, input }] } });
  const log = readCommands([edit('Edit', { file_path: '/w/a' }), edit('Write', { file_path: '/w/b' }), edit('NotebookEdit', { notebook_path: '/w/c' }), edit('Read', { file_path: '/w/d' })]);
  assert.deepEqual(log.edits, ['/w/a', '/w/b', '/w/c'].map(path => ({ path, at: Date.parse(at(3)) })));
});
