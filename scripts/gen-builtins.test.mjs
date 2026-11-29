import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { build, main } from './gen-builtins.mjs';

test('build.yml compiles and copies every extension in both jobs', () => {
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const { unshipped = [] } = JSON.parse(read('setup/builtins.config.json'));
  const ids = readdirSync(new URL('../extensions/', import.meta.url))
    .filter((id) => existsSync(new URL(`../extensions/${id}/package.json`, import.meta.url)))
    .filter((id) => !unshipped.includes(id));
  const compiled = ids.filter((id) => JSON.parse(read(`extensions/${id}/package.json`)).scripts?.compile);
  const yml = read('.github/workflows/build.yml');
  const all = (re) => [...yml.matchAll(re)].map((m) => m[1]);
  // The Linux job's two `for ext in` loops: compile first, then copy.
  const [linuxCompile = [], linuxCopy = []] = all(/for ext in ([^;]+); do/g).map((s) => s.split(' '));
  for (const [name, listed, expected] of [
    ['Windows compile', all(/Set-Location ide-overlay\/extensions\/(\S+)/g), compiled],
    ['Windows copy', all(/Copy-Item -Recurse -Force ide-overlay\/extensions\/(\S+)/g), ids],
    ['Linux compile', linuxCompile, compiled],
    ['Linux copy', linuxCopy, ids],
  ]) {
    assert.deepEqual(expected.filter((id) => !listed.includes(id)), [], `${name} list in build.yml misses these`);
  }
});

const pkgs = {
  'null-a': { displayName: 'A', description: 'a desc' },
  'null-b': { displayName: 'B', description: 'b desc', extensionDependencies: ['null.null-a', 'ms-vscode.cpptools'] },
};
const read = (id) => pkgs[id];

test('requires come from Null extensionDependencies only', () => {
  const m = build({ builtins: [{ id: 'null-a' }, { id: 'null-b' }] }, read, ['null-a', 'null-b']);
  assert.deepEqual(m.builtins[1].requires, ['null-a']);
  assert.equal(m.schema, 1);
});

test('defaults are on and unlocked; config can override them and add requires', () => {
  const m = build({ builtins: [{ id: 'null-a', default: false, locked: true }, { id: 'null-b', requires: ['null-a'] }] }, read, []);
  assert.deepEqual([m.builtins[0].default, m.builtins[0].locked], [false, true]);
  assert.deepEqual(m.builtins[1].requires, ['null-a']);
  assert.deepEqual([m.builtins[1].default, m.builtins[1].locked], [true, false]);
});

test('an extension folder missing from the config fails the build', () => {
  assert.throws(() => build({ builtins: [{ id: 'null-a' }] }, read, ['null-a', 'null-b']), /null-b is not listed/);
});

test('an unshipped extension may be missing from the config and stays out of the manifest', () => {
  const m = build({ builtins: [{ id: 'null-a' }], unshipped: ['null-b'] }, read, ['null-a', 'null-b']);
  assert.deepEqual(m.builtins.map((b) => b.id), ['null-a']);
  assert.equal(m.unshipped, undefined);
});

test('an extension cannot be both shipped and unshipped', () => {
  assert.throws(
    () => build({ builtins: [{ id: 'null-a' }], unshipped: ['null-a'] }, read, ['null-a']),
    /null-a is both/,
  );
});

test('a third-party entry needs its own label and description', () => {
  assert.throws(() => build({ builtins: [{ id: 'x-ext' }] }, read, []), /x-ext/);
  const m = build({ builtins: [{ id: 'x-ext', label: 'X', description: 'x' }] }, read, []);
  assert.equal(m.builtins[0].label, 'X');
});

test('the real repo config is consistent', () => {
  const m = main();
  const ids = new Set(m.builtins.map((b) => b.id));
  assert.equal(ids.size, m.builtins.length);
  assert.deepEqual(m.builtins.filter((b) => b.locked).map((b) => b.id).sort(), ['null-accounts', 'null-icons', 'null-theme', 'null-tools']);
  for (const b of m.builtins) for (const r of b.requires) assert.ok(ids.has(r), `${b.id} requires unknown ${r}`);
  assert.ok(m.builtins.find((b) => b.id === 'null-format').requires.includes('null-env'));
});

test('settings and marketplace pass through and default to empty', () => {
  const s = [{ key: 'files.autoSave', label: 'Auto save', kind: 'choice', default: 'off', options: [{ value: 'off', label: 'Off' }] }];
  const m = build({ builtins: [{ id: 'null-a' }], settings: s }, read, ['null-a']);
  assert.deepEqual(m.settings, s);
  assert.deepEqual(m.marketplace, []);
  const bare = build({ builtins: [{ id: 'null-a' }] }, read, []);
  assert.deepEqual([bare.settings, bare.marketplace], [[], []]);
});

test('the real repo settings table lists the seven first-run settings with valid defaults', () => {
  const { settings, marketplace } = main();
  assert.deepEqual(settings.map((s) => s.key), [
    'workbench.colorTheme', 'editor.fontFamily', 'editor.fontSize', 'files.autoSave',
    'editor.formatOnSave', 'window.menuBarVisibility', 'null.updates.check',
  ]);
  for (const s of settings) {
    assert.ok(s.label && s.description, `${s.key} needs a label and a description`);
    assert.ok(['choice', 'bool', 'number', 'text'].includes(s.kind), s.key);
    if (s.kind === 'choice') assert.ok(s.options.some((o) => o.value === s.default), `${s.key} default is not an option`);
    if (s.kind === 'bool') assert.equal(typeof s.default, 'boolean', s.key);
    if (s.kind === 'number') assert.ok(s.default >= s.min && s.default <= s.max, `${s.key} default out of range`);
    if (s.kind === 'text') assert.equal(typeof s.default, 'string', s.key);
  }
  assert.deepEqual(marketplace, []);
});
