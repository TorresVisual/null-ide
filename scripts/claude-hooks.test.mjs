import assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const hook = fileURLToPath(new URL('../.claude/hooks/block-compiled-output.js', import.meta.url));

function denies(filePath) {
  const input = JSON.stringify({ tool_input: { file_path: filePath } });
  return execFileSync('node', [hook], { input, encoding: 'utf8' }).includes('"deny"');
}

test('the hook blocks compiled output at any depth, not sources', () => {
  assert.ok(denies('D:\\r\\extensions\\null-tools\\out\\extension.js'));
  assert.ok(denies('/r/extensions/null-accounts/out/providers/github.js'));
  assert.ok(!denies('/r/extensions/null-accounts/src/providers/github.ts'));
});
