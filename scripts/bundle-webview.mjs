// Builds one plain webview script from global-scope sources, in place of tsc's removed `outFile`.
// Usage, from an extension folder: node ../../scripts/bundle-webview.mjs <tsconfig> <output.js>
// tsc compiles each file into a temp folder; the results are joined in the tsconfig's `include` order.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const USE_STRICT = /^(['"])use strict\1;\r?\n/m;

export function joinScripts(scripts) {
  const strict = scripts.some((s) => USE_STRICT.test(s));
  return (strict ? "'use strict';\n" : '') + scripts.map((s) => s.replace(USE_STRICT, '')).join('');
}

function bundle(tsconfig, output) {
  // The configs are plain JSON; `include` lists literal files under src/, dependencies first.
  const { include } = JSON.parse(fs.readFileSync(tsconfig, 'utf8'));
  // TypeScript's `exports` does not list `bin/tsc`, so resolve it from the package folder.
  const manifest = createRequire(path.resolve('package.json')).resolve('typescript/package.json');
  const tsc = path.join(path.dirname(manifest), 'bin', 'tsc');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'null-webview-'));
  try {
    execFileSync(process.execPath, [tsc, '-p', tsconfig, '--noEmit', 'false', '--outDir', temp], { stdio: 'inherit' });
    const scripts = include.map((source) => {
      const emitted = path.join(temp, path.relative('src', source)).replace(/\.ts$/, '.js');
      return fs.readFileSync(emitted, 'utf8');
    });
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, joinScripts(scripts));
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [tsconfig, output] = process.argv.slice(2);
  bundle(tsconfig, output);
}
