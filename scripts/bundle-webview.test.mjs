import { test } from 'node:test';
import assert from 'node:assert/strict';
import { joinScripts } from './bundle-webview.mjs';

test('joins scripts in the given order', () => {
  assert.equal(joinScripts(['const a = 1;\n', 'const b = a;\n']), 'const a = 1;\nconst b = a;\n');
});

test("keeps only the first file's 'use strict'", () => {
  assert.equal(
    joinScripts(["'use strict';\nconst a = 1;\n", "'use strict';\nconst b = 2;\n", '"use strict";\n']),
    "'use strict';\nconst a = 1;\nconst b = 2;\n",
  );
});

test("moves 'use strict' to the top, so it covers the whole bundle", () => {
  assert.equal(
    joinScripts(['// header\nconst a = 1;\n', "'use strict';\nconst b = 2;\n"]),
    "'use strict';\n// header\nconst a = 1;\nconst b = 2;\n",
  );
});

test('leaves a nested directive alone and skips empty files', () => {
  const nested = "(function () {\n    'use strict';\n})();\n";
  assert.equal(joinScripts(['', nested]), nested);
});
