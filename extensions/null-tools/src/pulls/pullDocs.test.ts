'use strict';

import assert from 'node:assert';
import test from 'node:test';
import { DocRef, PLACEHOLDER, decodeBlob, docQuery, parseDocQuery } from './pullDocs';

const ref: DocRef = {
  owner: 'TorresVisual', repo: 'null-ide', pull: 12, path: 'src/a b/é.ts',
  sha: 'a'.repeat(40), head: 'b'.repeat(40), side: 'LEFT',
};

test('docQuery / parseDocQuery round-trip, including spaces and unicode in the path', () => {
  assert.deepStrictEqual(parseDocQuery(`/${ref.path}`, docQuery(ref)), ref);
});

test('parseDocQuery rejects a traversal path, dot-only owner/repo, short shas, a bad side and a bad pull number', () => {
  const q = (over: Partial<DocRef>) => docQuery({ ...ref, ...over });
  assert.strictEqual(parseDocQuery('/src/../../etc/passwd', q({})), null);
  assert.strictEqual(parseDocQuery('/', q({})), null);
  assert.strictEqual(parseDocQuery('/a.ts', q({ owner: '..' })), null);
  assert.strictEqual(parseDocQuery('/a.ts', q({ repo: 'a/b' })), null);
  assert.strictEqual(parseDocQuery('/a.ts', q({ sha: 'abc123' })), null);
  assert.strictEqual(parseDocQuery('/a.ts', q({ head: 'z'.repeat(40) })), null);
  assert.strictEqual(parseDocQuery('/a.ts', q({ side: 'MIDDLE' as DocRef['side'] })), null);
  assert.strictEqual(parseDocQuery('/a.ts', q({ pull: 0 })), null);
  assert.strictEqual(parseDocQuery('/a.ts', ''), null);
});

test('parseDocQuery accepts 40 (SHA-1) or 64 (SHA-256) hex characters and no other length', () => {
  for (const n of [40, 64]) {
    const full = { ...ref, sha: 'a'.repeat(n), head: 'b'.repeat(n) };
    assert.deepStrictEqual(parseDocQuery(`/${full.path}`, docQuery(full)), full);
  }
  for (const n of [39, 41, 63, 65]) {
    assert.strictEqual(parseDocQuery('/a.ts', docQuery({ ...ref, sha: 'a'.repeat(n) })), null, `sha ${n}`);
    assert.strictEqual(parseDocQuery('/a.ts', docQuery({ ...ref, head: 'b'.repeat(n) })), null, `head ${n}`);
  }
});

test('decodeBlob returns text as UTF-8 and replaces a binary file with the placeholder', () => {
  assert.strictEqual(decodeBlob(Buffer.from('héllo\n', 'utf8')), 'héllo\n');
  assert.strictEqual(decodeBlob(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01])), PLACEHOLDER);
  assert.strictEqual(decodeBlob(Buffer.alloc(0)), '');
});
