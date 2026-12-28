'use strict';

import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as fs from 'fs';
import * as path from 'path';

// Anti-goals of the Claude context meter (docs/specs/claude-context-design.md): never spawn
// `claude`, never write under ~/.claude, never touch the network.
// "http" alone is not banned: the panel's CSP meta tag is `http-equiv`; real network use is.
const BANNED: Array<[string, RegExp]> = [
  ['child_process', /child_process/],
  ['exec(', /\bexec\(/],
  ['spawn(', /\bspawn\(/],
  ['writeFile', /writeFile/],
  ['appendFile', /appendFile/],
  ['fetch(', /\bfetch\(/],
  ['http(s) URL or module', /https?:\/\/|from ['"]https?['"]|require\(['"]https?['"]\)/],
];

test('src/claudeContext and src/claudeCommands never spawn, write files or use the network', () => {
  const src = path.resolve(__dirname, '..', '..', 'src');
  for (const folder of ['claudeContext', 'claudeCommands']) {
    const dir = path.join(src, folder);
    const sources = fs.readdirSync(dir).filter(f => f.endsWith('.ts') && !f.endsWith('.test.ts'));
    assert.ok(sources.length >= 5, 'expected to scan the sources in ' + folder);
    for (const file of sources) {
      const text = fs.readFileSync(path.join(dir, file), 'utf8');
      for (const [name, re] of BANNED) assert.ok(!re.test(text), `${file} contains ${name}`);
    }
  }
});

test('the banned patterns catch what they are meant to catch', () => {
  const hit = (s: string) => BANNED.some(([, re]) => re.test(s));
  assert.ok(hit("import { spawn } from 'child_process'"));
  assert.ok(hit('fs.writeFileSync(p, x)'));
  assert.ok(hit("const https = require('https')"));
  assert.ok(hit('await fetch(url)'));
  assert.ok(!hit('<meta http-equiv="Content-Security-Policy">'));
  assert.ok(!hit('vscode.commands.executeCommand(x)'));
});
