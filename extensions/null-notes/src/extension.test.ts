import test from 'node:test';
import assert from 'node:assert/strict';
import * as path from 'path';

// out/ -> extension root
const root = path.join(__dirname, '..');

test('the manifest entry point loads and exports activate', () => {
    const { main } = require(path.join(root, 'package.json'));
    assert.equal(typeof require(path.join(root, main)).activate, 'function');
});
