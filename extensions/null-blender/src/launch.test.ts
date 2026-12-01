import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { launchBlender } from './launch';

const dir = mkdtempSync(join(tmpdir(), 'null-blender-launch-'));
test.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));

const never = () => assert.fail('the system default must not be used');

async function waitFor(file: string): Promise<string> {
  for (let i = 0; i < 200; i++) {
    if (existsSync(file)) {
      const text = readFileSync(file, 'utf8');
      if (text) return text;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  return assert.fail(`${file} never appeared`);
}

// Node stands in for Blender: it runs the "file" it is handed, which records how it was started.
test('starts the configured program with the file as its only argument, in the file folder', async () => {
  const file = join(dir, 'my model & friends.BLEND');
  const marker = join(dir, 'started.json');
  writeFileSync(
    file,
    `require('fs').writeFileSync(${JSON.stringify(marker)}, JSON.stringify([process.argv.slice(1), process.cwd()]))`,
  );
  // "Copy as path" in Explorer wraps the path in quotes.
  assert.equal(await launchBlender(file, ` "${process.execPath}" `, never), undefined);
  const [args, cwd] = JSON.parse(await waitFor(marker));
  assert.deepEqual(args, [file]);
  assert.equal(cwd.toLowerCase(), dirname(file).toLowerCase());
});

test('reports a configured program that cannot be started', async () => {
  for (const program of [join(dir, 'no-such-blender.exe'), dir]) {
    const reason = await launchBlender(join(dir, 'a.blend'), program, never);
    assert.ok(reason?.includes(program), reason);
  }
});

// The system would run a script or program it is asked to "open", so only .blend files are handed over.
test('refuses a file that is not a .blend file', async () => {
  for (const file of [join(dir, 'setup.bat'), join(dir, 'model.blend.exe'), join(dir, 'blend')]) {
    for (const program of ['', process.execPath]) {
      assert.match((await launchBlender(file, program, never))!, /not a \.blend file/);
    }
  }
});

// Windows looks for a bare program name in the working folder first, which is the folder of the .blend file.
test('refuses a program that is not given as a full path', async () => {
  const file = join(dir, 'relative.blend');
  const marker = join(dir, 'relative.marker');
  writeFileSync(file, `require('fs').writeFileSync(${JSON.stringify(marker)}, 'ran')`);
  for (const program of ['node', './node']) {
    assert.match((await launchBlender(file, program, never))!, /full path/);
  }
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(existsSync(marker), false);
});

test('reports a batch file instead of throwing', { skip: process.platform !== 'win32' }, async () => {
  const script = join(dir, 'wrapper.cmd');
  writeFileSync(script, '@echo off\r\n');
  const reason = await launchBlender(join(dir, 'a.blend'), script, never);
  assert.ok(reason?.includes(script), reason);
});

test('with no program configured, asks the system to open the file', async () => {
  let asked = 0;
  assert.equal(await launchBlender('a.blend', '  ', async () => ++asked > 0), undefined);
  assert.equal(asked, 1);
});

test('reports a system that cannot open the file', async () => {
  assert.match((await launchBlender('a.blend', '', async () => false))!, /associated with \.blend/);
  const reason = await launchBlender('a.blend', '', async () => {
    throw new Error('shell said no');
  });
  assert.equal(reason, 'shell said no');
});
