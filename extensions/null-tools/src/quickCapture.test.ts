import { test } from 'node:test';
import assert from 'node:assert';
import type { TestContext } from 'node:test';
import * as fs from 'node:fs';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';
import { captureIdea, ideaText, issueTitle, loopbackHub } from './quickCapture';

test('the note is the typed line, then the open file and the Claude session', () => {
  assert.equal(
    ideaText('cache the logos', 'src/foo.ts', 'Fix the updater'),
    'cache the logos\n\nFile: src/foo.ts\nClaude session: Fix the updater',
  );
  assert.equal(ideaText('  cache the logos  ', undefined, 'Fix'), 'cache the logos\n\nClaude session: Fix');
  assert.equal(ideaText('cache the logos'), 'cache the logos');
  assert.equal(ideaText('x', 'a.ts', 'Fix', 206), 'x\n\nFile: a.ts\nClaude session: Fix\nIssue: #206');
});

test('only loopback http addresses are accepted as the Hub', () => {
  assert.equal(loopbackHub('http://127.0.0.1:4747'), 'http://127.0.0.1:4747');
  assert.equal(loopbackHub('http://localhost:5000/'), 'http://localhost:5000');
  assert.equal(loopbackHub('http://[::1]:4747'), 'http://[::1]:4747');
  for (const bad of [
    'http://192.168.1.5:4747', 'http://example.com', 'http://127.0.0.1.evil.example', 'http://localhost.evil.example',
    'http://127.0.0.1@evil.example', 'http://user:pw@127.0.0.1', 'https://127.0.0.1', 'file:///c:/x', '127.0.0.1:4747', '',
  ]) {
    assert.equal(loopbackHub(bad), undefined, bad);
  }
});

test('the issue line carries the title when GitHub gave one', () => {
  assert.equal(ideaText('x', undefined, undefined, 206, 'Quick capture'), 'x\n\nIssue: #206 Quick capture');
});

test('an issue title is one line, and a failed or slow lookup gives none', async () => {
  assert.equal(await issueTitle(async () => ({ title: ' Quick\r\ncapture ' })), 'Quick capture');
  assert.equal(await issueTitle(async () => ({ message: 'Not Found' })), undefined);
  assert.equal(await issueTitle(async () => { throw new Error('offline'); }), undefined);
  assert.equal(await issueTitle(() => new Promise(() => {}), 10), undefined);
});

const EMPTY_VERSION = 'da39a3ee5e6b4b0d3255bfef95601890afd80709'; // sha1 of ''

// Answers like the Hub's /api/state and /api/ideas routes and records what arrived.
async function fakeHub(t: TestContext, answers: { fill?: number; state?: number } = {}) {
  const calls: [string, unknown][] = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', c => { raw += c; });
    req.on('end', () => {
      calls.push([`${req.method} ${req.url}`, raw ? JSON.parse(raw) : undefined]);
      const send = (code: number, body: unknown) => { res.writeHead(code); res.end(JSON.stringify(body)); };
      if (req.url === '/api/state') return send(answers.state ?? 200, [{ name: 'Registered Name', path: path.resolve('/work/app') }]);
      if (req.url === '/api/ideas') return send(200, { id: 'abc-1' });
      if (req.url === '/api/ideas/abc-1') return send(answers.fill ?? 200, {});
      send(200, {});
    });
  });
  await new Promise<void>(ok => server.listen(0, '127.0.0.1', ok));
  t.after(() => { server.close(); });
  return { calls, address: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

function tempDir(t: TestContext): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quick-capture-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('the idea is saved under the registered project of the open folder', async t => {
  const hub = await fakeHub(t);
  const keepDir = path.join(tempDir(t), 'notes');
  const result = await captureIdea({
    address: hub.address, line: 'cache the logos', text: 'cache the logos\n\nFile: a.ts',
    folder: { path: path.resolve('/work/app') + path.sep, name: 'app' }, keepDir,
  });
  assert.deepEqual(result, { saved: true, project: 'Registered Name' });
  assert.deepEqual(hub.calls, [
    ['GET /api/state', undefined],
    ['POST /api/ideas', { project: 'Registered Name' }],
    ['POST /api/ideas/abc-1', { text: 'cache the logos\n\nFile: a.ts', version: EMPTY_VERSION }],
  ]);
  assert.equal(fs.existsSync(keepDir), false);
});

test('an unregistered folder is sent by its name, no folder as General', async t => {
  const hub = await fakeHub(t);
  const keepDir = tempDir(t);
  const base = { address: hub.address, line: 'x', text: 'x', keepDir };
  await captureIdea({ ...base, folder: { path: path.resolve('/work/other'), name: 'other' } });
  await captureIdea(base);
  assert.deepEqual(hub.calls.filter(c => c[0] === 'POST /api/ideas').map(c => c[1]), [{ project: 'other' }, { project: '' }]);
});

test('a refused note is written to a file and the empty idea is removed', async t => {
  const hub = await fakeHub(t, { fill: 413 });
  const root = tempDir(t);
  const keepDir = path.join(root, '.null', 'notes');
  const result = await captureIdea({ address: hub.address, line: 'Cache the logos!', text: 'Cache the logos!\n\nFile: a.ts', keepDir, gitignoreRoot: root });
  assert.ok(!result.saved);
  assert.equal(result.reason, 'the Hub answered 413');
  assert.equal(result.file, path.join(keepDir, 'idea-cache-the-logos.md'));
  assert.equal(fs.readFileSync(result.file, 'utf8'), 'Cache the logos!\n\nFile: a.ts\n');
  assert.equal(fs.readFileSync(path.join(root, '.gitignore'), 'utf8'), '.null/\n');
  assert.deepEqual(hub.calls.at(-1), ['POST /api/ideas/abc-1/delete', { version: EMPTY_VERSION }]);
});

test('an unreachable Hub keeps the text, and a second note does not replace the first', async t => {
  const closed = http.createServer();
  await new Promise<void>(ok => closed.listen(0, '127.0.0.1', ok));
  const address = `http://127.0.0.1:${(closed.address() as AddressInfo).port}`;
  await new Promise(ok => closed.close(ok));
  const keepDir = tempDir(t);
  const first = await captureIdea({ address, line: 'same', text: 'same', keepDir });
  const second = await captureIdea({ address, line: 'same', text: 'same', keepDir });
  assert.ok(!first.saved && !second.saved);
  assert.equal(first.reason, 'the Hub could not be reached');
  assert.notEqual(first.file, second.file);
  assert.equal(fs.readFileSync(second.file, 'utf8'), 'same\n');
});

test('a non-loopback address is never contacted and the text is kept', async t => {
  const result = await captureIdea({ address: 'http://example.com', line: 'x', text: 'x', keepDir: tempDir(t) });
  assert.ok(!result.saved);
  assert.equal(result.reason, 'null.quickCapture.hubUrl is not a loopback http address');
});
