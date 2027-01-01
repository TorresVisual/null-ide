'use strict';

import assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, TestContext } from 'node:test';
import { findPythonEnv } from './pythonVenv';

/** A temp folder holding the given files; removed when the test ends. */
function folder(t: TestContext, ...files: string[]): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'null-venv-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), '');
  }
  return root;
}

test('a folder without a venv yields nothing', t => {
  assert.strictEqual(findPythonEnv({ dirs: [folder(t, 'main.py')], platform: 'linux', processEnv: {} }), undefined);
});

test('a Unix .venv is used: bin goes first on PATH and VIRTUAL_ENV is set', t => {
  const root = folder(t, '.venv/bin/python');
  const found = findPythonEnv({ dirs: [root], platform: 'linux', processEnv: { PATH: '/usr/bin' } });
  assert.deepStrictEqual(found, {
    label: '.venv',
    env: { PATH: `${path.join(root, '.venv', 'bin')}:/usr/bin`, VIRTUAL_ENV: path.join(root, '.venv') },
  });
});

test('a Windows venv is used through Scripts\\python.exe, keeping the spelling of Path', t => {
  const root = folder(t, 'venv/Scripts/python.exe');
  const found = findPythonEnv({ dirs: [root], platform: 'win32', processEnv: { Path: 'C:\\Windows' } });
  assert.deepStrictEqual(found, {
    label: 'venv',
    env: { Path: `${path.join(root, 'venv', 'Scripts')};C:\\Windows`, VIRTUAL_ENV: path.join(root, 'venv') },
  });
});

test('a venv of the other platform, or a folder without an interpreter, is ignored', t => {
  const root = folder(t, '.venv/Scripts/python.exe', 'venv/readme.txt');
  assert.strictEqual(findPythonEnv({ dirs: [root], platform: 'linux', processEnv: {} }), undefined);
});

test('.venv wins over venv, and the first folder over the second', t => {
  const root = folder(t, '.venv/bin/python', 'venv/bin/python', 'sub/venv/bin/python');
  assert.strictEqual(findPythonEnv({ dirs: [root], platform: 'linux', processEnv: {} })?.env.VIRTUAL_ENV, path.join(root, '.venv'));
  const sub = path.join(root, 'sub');
  assert.strictEqual(findPythonEnv({ dirs: [sub, root], platform: 'linux', processEnv: {} })?.env.VIRTUAL_ENV, path.join(sub, 'venv'));
});

test('a configured interpreter wins over .venv', t => {
  const root = folder(t, '.venv/bin/python', 'envs/tools/bin/python', 'envs/tools/pyvenv.cfg');
  const found = findPythonEnv({ dirs: [root], configured: 'envs/tools/bin/python', platform: 'linux', processEnv: {} });
  assert.strictEqual(found?.label, 'tools');
  assert.strictEqual(found?.env.VIRTUAL_ENV, path.join(root, 'envs', 'tools'));
});

test('a configured interpreter outside any venv goes on PATH without VIRTUAL_ENV', t => {
  const root = folder(t, 'py312/python.exe');
  const found = findPythonEnv({ dirs: [root], configured: path.join(root, 'py312', 'python.exe'), platform: 'win32', processEnv: {} });
  assert.deepStrictEqual(found, { label: 'py312', env: { PATH: path.join(root, 'py312') } });
});

test('a configured value that is a bare command or does not exist falls back to the venv', t => {
  const root = folder(t, '.venv/bin/python');
  for (const configured of ['python', 'gone/bin/python']) {
    assert.strictEqual(findPythonEnv({ dirs: [root], configured, platform: 'linux', processEnv: {} })?.label, '.venv', configured);
  }
});

test('a relative configured interpreter is read from the project root, not the button folder', t => {
  const root = folder(t, 'env/bin/python', 'env/pyvenv.cfg', 'sub/main.py');
  const found = findPythonEnv({ dirs: [path.join(root, 'sub'), root], root, configured: 'env/bin/python', platform: 'linux', processEnv: {} });
  assert.strictEqual(found?.env.VIRTUAL_ENV, path.join(root, 'env'));
});

test('a relative button folder is looked in below the project root', t => {
  const root = folder(t, '.venv/bin/python', 'backend/.venv/bin/python');
  const found = findPythonEnv({ dirs: ['backend', root], root, platform: 'linux', processEnv: {} });
  assert.strictEqual(found?.env.VIRTUAL_ENV, path.join(root, 'backend', '.venv'));
});

test('a configured path under the home folder may start with ~', t => {
  const home = folder(t, 'envs/x/bin/python', 'envs/x/pyvenv.cfg');
  const found = findPythonEnv({ dirs: [folder(t, '.venv/bin/python')], home, configured: '~/envs/x/bin/python', platform: 'linux', processEnv: {} });
  assert.strictEqual(found?.env.VIRTUAL_ENV, path.join(home, 'envs', 'x'));
});

test('a Windows interpreter outside a venv also brings its Scripts folder, for pip and pytest', t => {
  const root = folder(t, 'conda/python.exe', 'conda/Scripts/pip.exe');
  const found = findPythonEnv({ dirs: [root], configured: 'conda/python.exe', platform: 'win32', processEnv: {} });
  assert.strictEqual(found?.env.PATH, `${path.join(root, 'conda')};${path.join(root, 'conda', 'Scripts')}`);
});

test('a system interpreter in bin is named after itself, not "bin"', t => {
  const root = folder(t, 'usr/bin/python3');
  assert.strictEqual(findPythonEnv({ dirs: [root], configured: 'usr/bin/python3', platform: 'linux', processEnv: {} })?.label, 'python3');
});

test('a configured network share path is never touched', t => {
  const root = folder(t, '.venv/bin/python');
  for (const configured of ['\\\\host\\share\\python.exe', '//host/share/python']) {
    assert.strictEqual(findPythonEnv({ dirs: [root], configured, platform: 'win32', processEnv: {} }), undefined, configured);
  }
});

test('PATH entries from terminal.integrated.env stay behind the venv', t => {
  const root = folder(t, 'venv/Scripts/python.exe');
  const found = findPythonEnv({
    dirs: [root], platform: 'win32', processEnv: { Path: 'C:/Windows' },
    terminalEnv: { PATH: 'C:/tools;${env:PATH};${workspaceFolder}/bin' },
  });
  assert.strictEqual(found?.env.Path, `${path.join(root, 'venv', 'Scripts')};C:/tools;C:/Windows;${root}/bin`);
});

test('a terminal.integrated.env that removes PATH leaves only the venv on it', t => {
  const root = folder(t, '.venv/bin/python');
  const found = findPythonEnv({ dirs: [root], platform: 'linux', processEnv: { PATH: '/usr/bin' }, terminalEnv: { PATH: null } });
  assert.strictEqual(found?.env.PATH, path.join(root, '.venv', 'bin'));
});

test('python3 in a Windows venv is reported: the venv has only python.exe', t => {
  const root = folder(t, '.venv/Scripts/python.exe');
  const names = (command: string) => findPythonEnv({ dirs: [root], platform: 'win32', processEnv: {}, command })?.foreignNames;
  assert.deepStrictEqual(names('python3 -c "import sys"'), ['python3']);
  assert.deepStrictEqual(names('cd src && python3.exe main.py'), ['python3']);
  for (const command of ['python main.py', 'C:/py/python3 main.py', 'python3-config --libs', 'echo mypython3']) {
    assert.strictEqual(names(command), undefined, command);
  }
});

test('python next to a configured versioned interpreter is reported when it is missing or another file', t => {
  const root = folder(t, 'x/bin/python3.12', 'y/bin/python3.12', 'y/bin/python');
  for (const configured of ['x/bin/python3.12', 'y/bin/python3.12']) {
    const found = findPythonEnv({ dirs: [root], configured, platform: 'linux', processEnv: {}, command: 'python main.py' });
    assert.deepStrictEqual(found?.foreignNames, ['python'], configured);
  }
});

test('python that links to the configured versioned interpreter is not reported', { skip: process.platform === 'win32' }, t => {
  const root = folder(t, 'x/bin/python3.12');
  fs.symlinkSync('python3.12', path.join(root, 'x', 'bin', 'python'));
  const found = findPythonEnv({ dirs: [root], configured: 'x/bin/python3.12', platform: 'linux', processEnv: {}, command: 'python main.py' });
  assert.strictEqual(found?.foreignNames, undefined);
});
