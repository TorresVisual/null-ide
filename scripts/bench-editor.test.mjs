import assert from 'node:assert/strict';
import { test } from 'node:test';

import { fixtureText, summarize, toMarkdown } from './bench-editor.mjs';

test('a line fixture has the requested number of lines and a marker on the first', () => {
	const text = fixtureText({ lines: 1000, marker: 'MARK-1' });
	const lines = text.split('\n');
	assert.equal(lines.length, 1000);
	assert.match(lines[0], /MARK-1/);
});

test('a line fixture contains comments that span several lines and are all closed', () => {
	const text = fixtureText({ lines: 1000, marker: 'm' });
	const opened = text.match(/\/\*/g).length;
	assert.ok(opened >= 10);
	assert.equal(text.match(/\*\//g).length, opened);
});

test('a long-line fixture is one line of valid JSON of about the requested size', () => {
	const text = fixtureText({ bytes: 100_000, marker: 'MARK-2' });
	assert.ok(!text.includes('\n'));
	assert.ok(text.length >= 100_000 && text.length < 101_000, `length ${text.length}`);
	assert.equal(JSON.parse(text).marker, 'MARK-2');
});

test('summarize gives median and 95th percentile', () => {
	const values = Array.from({ length: 20 }, (_, i) => 20 - i); // 20..1, unsorted on purpose
	assert.deepEqual(summarize(values), { median: 10.5, p95: 19 });
	assert.deepEqual(summarize([7]), { median: 7, p95: 7 });
});

test('the report has one row per file and variant, with a dash for a missing value', () => {
	const table = toMarkdown([
		{ file: 'a.ts', variant: 'null', openMs: 120.4, typeMs: { median: 8.2, p95: 20 }, memoryMb: 512.6 },
	]);
	const rows = table.trim().split('\n');
	assert.equal(rows.length, 3);
	assert.equal(rows[2], '| a.ts | null | 120 | 8 / 20 | - | - | - | 513 |');
});
