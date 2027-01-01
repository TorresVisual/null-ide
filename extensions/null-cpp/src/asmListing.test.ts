// Fixtures in testdata/ are real compiler output for main.cpp (twice() lives in util.h):
//   4-7  template square, 9-18 pick (switch), 20-27 main
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { parseGnuAsm, parseMsvcListing, selectAsm, mangledSymbols, applyDemangled, functionAt, functionNamed, decodeListing, batches, type Listing, type Range } from './asmListing';

const read = (name: string) => 
  fs.readFileSync(path.join(__dirname, '..', 'src', 'testdata', name), 'utf8').replaceAll('\r\n', '\n');
const isMain = (file: string) => /main\.cpp$/.test(file);
const isOwn = (file: string) => /first\.cpp$/.test(file);
const PICK: Range = { start: 9, end: 18 };

const LISTINGS: Array<[string, Listing]> = [
  ['gcc -O0', parseGnuAsm(read('gcc-O0.s'))],
  ['gcc -O2', parseGnuAsm(read('gcc-O2.s'))],
  ['clang-cl', parseGnuAsm(read('clangcl-O0.asm'))],
  ['cl /Od', parseMsvcListing(read('msvc-O0.asm'))],
  ['cl /O2', parseMsvcListing(read('msvc-O2.asm'))],
];

for (const [name, listing] of LISTINGS) {
  test(`${name}: shows only the chosen function, mapped to its source lines`, () => {
    const view = selectAsm(listing, { isSource: isMain, range: PICK });
    const text = view.lines.join('\n');
    assert.match(view.lines[0], /pick/);
    assert.doesNotMatch(text, /^(_Z4mainv|main)\b/m);
    assert.doesNotMatch(text, /__local_stdio_printf_options|^printf/m);
    assert.equal(view.sourceLines.length, view.lines.length);
    const mapped = view.sourceLines.filter((l): l is number => l !== undefined);
    assert.ok(mapped.length > 0);
    assert.ok(mapped.every((l) => l >= PICK.start && l <= PICK.end), `mapped outside pick: ${mapped.join(',')}`);
  });

  test(`${name}: hides directives and comment lines`, () => {
    const view = selectAsm(listing, { isSource: isMain, range: { start: 20, end: 27 } });
    assert.match(view.lines[0], /^main\b/);
    for (const line of view.lines) {
      assert.doesNotMatch(line, /^\s*(\.(cfi|loc|cv_|file|section|seh|p2align|text|def)|[;#]|INCLUDE|_TEXT)/);
    }
  });
}

const gcc = LISTINGS[0][1];
const msvc = LISTINGS[3][1];

test('maps an instruction to the line that produced it', () => {
  for (const [listing, instruction] of [[gcc, /mov\s+eax, 23/], [msvc, /mov\s+eax, 23/]] as const) {
    const view = selectAsm(listing, { isSource: isMain, range: PICK });
    assert.equal(view.sourceLines[view.lines.findIndex((l) => instruction.test(l))], 12);
  }
});

test('keeps labels that are used, with the jump table that names them, and drops the rest', () => {
  const text = selectAsm(gcc, { isSource: isMain, range: PICK }).lines.join('\n');
  assert.match(text, /^\.L6:$/m);
  assert.match(text, /\.long\s+\.L10-\.L6/);
  assert.match(text, /^\.L10:$/m);
  assert.doesNotMatch(text, /^\.LFB\d+:/m);
});

test('code inlined from a header stays in the function but has no source line', () => {
  for (const [, listing] of [LISTINGS[1], LISTINGS[4]]) {
    const view = selectAsm(listing, { isSource: isMain, range: PICK });
    const lea = view.lines.findIndex((l) => /lea\s+eax, (DWORD PTR )?\[r(di|cx)\+r(di|cx)\]/.test(l));
    assert.ok(lea > 0);
    assert.equal(view.sourceLines[lea], undefined);
  }
});

test('a selection shows only the instructions of the selected lines', () => {
  const view = selectAsm(gcc, { isSource: isMain, range: PICK, selection: { start: 12, end: 13 } });
  const mapped = new Set(view.sourceLines.filter((l) => l !== undefined));
  assert.deepEqual([...mapped].sort(), [12, 13]);
  assert.match(view.lines.join('\n'), /mov\s+eax, 37/);
  assert.doesNotMatch(view.lines.join('\n'), /mov\s+eax, 11|push\s+rbp/);
});

test('without a range every function of the file is shown, and no header functions', () => {
  const text = selectAsm(gcc, { isSource: isMain }).lines.join('\n');
  assert.match(text, /^_Z4picki:/m);
  assert.match(text, /^main:/m);
  assert.match(text, /^_Z6squareIiET_S0_:/m);
  assert.doesNotMatch(text, /^_Z5twicei:/m);
});

test('raw shows the whole listing and still maps lines', () => {
  const view = selectAsm(gcc, { isSource: isMain, range: PICK, raw: true });
  assert.equal(view.lines.join('\n'), read('gcc-O0.s').trimEnd());
  assert.equal(view.sourceLines[view.lines.findIndex((l) => /mov\s+eax, 23/.test(l))], 12);
});

test('finds mangled names and replaces them with demangled ones', () => {
  const lines = ['_Z6squarei:', '\tcall\t_Z6squarei', '\tcall\t"?pick@@YAHH@Z"', 'f\t?pick@@YAHH@Z'];
  assert.deepEqual(mangledSymbols(lines), ['_Z6squarei', '?pick@@YAHH@Z']);
  const names = new Map([['_Z6squarei', 'square(int)'], ['?pick@@YAHH@Z', 'int pick(int)']]);
  assert.deepEqual(applyDemangled(lines, names), ['square(int):', '\tcall\tsquare(int)', '\tcall\tint pick(int)', 'f\tint pick(int)']);
});

const SYMBOLS = [
  { name: 'Box', start: 1, end: 20, isFunction: false },
  { name: 'size', start: 3, end: 5, isFunction: true },
  { name: 'size', start: 8, end: 10, isFunction: true },
  { name: 'outer', start: 22, end: 40, isFunction: true },
  { name: 'inner', start: 25, end: 27, isFunction: true },
];

test('finds the innermost function around a line', () => {
  assert.equal(functionAt(SYMBOLS, 26)?.name, 'inner');
  assert.equal(functionAt(SYMBOLS, 30)?.name, 'outer');
  assert.equal(functionAt(SYMBOLS, 15), undefined);
});

test('finds a function again after lines moved, by name and nearest position', () => {
  assert.equal(functionNamed(SYMBOLS, 'size', 9)?.start, 8);
  assert.equal(functionNamed(SYMBOLS, 'size', 2)?.start, 3);
  assert.equal(functionNamed(SYMBOLS, 'gone', 2), undefined);
});

const ofFile = (name: string) => (file: string) => file === name;

test('clang DWARF: joins the directory and name of a .file directive', () => {
  const listing = parseGnuAsm(read('clang-O0-split.s'));
  const view = selectAsm(listing, { isSource: ofFile('/mnt/c/proj/src/main.cpp'), range: PICK });
  assert.match(view.lines[0] ?? '', /pick/);
});

test('appends the data that shown code refers to, wherever the compiler put it', () => {
  const clang = selectAsm(parseGnuAsm(read('clang-O0-split.s')), { isSource: ofFile('/mnt/c/proj/src/main.cpp'), range: PICK });
  const text = clang.lines.join('\n');
  assert.match(text, /^\.LJTI0_0:/m);
  assert.match(text, /\.long\s+\.LBB0_\d+-\.LJTI0_0/);
  // The labels the table jumps to are therefore used.
  assert.match(text, /^\.LBB0_1:/m);
  const gccO2 = selectAsm(LISTINGS[1][1], { isSource: isMain, range: PICK }).lines.join('\n');
  assert.match(gccO2, /^CSWTCH\.3:\n\s+\.long\s+11/m);
});

test('a function that starts with code inlined from a header is still shown', () => {
  const view = selectAsm(parseGnuAsm(read('clangcl-O2-inline.asm')), { isSource: isOwn, range: { start: 3, end: 5 } });
  assert.match(view.lines[0] ?? '', /first/);
});

test('a function is placed by where it is declared, not by code inlined into it from further down', () => {
  const listing = parseGnuAsm(
    ['f:', '\t.file 1 "a.cpp"', '\t.loc 1 3 0', '\tpush\trbp', '\t.loc 1 30 0', '\tinc\teax', '\t.loc 1 4 0', '\tret', '.Lfunc_end0:'].join('\n')
  );
  const options = { isSource: ofFile('a.cpp') };
  assert.equal(selectAsm(listing, { ...options, range: { start: 3, end: 5 } }).lines[0], 'f:');
  assert.deepEqual(selectAsm(listing, { ...options, range: { start: 29, end: 31 } }).lines, []);
});

test('decodes non-ASCII paths from octal escapes and from an ANSI listing', () => {
  const listing = parseGnuAsm(['f:', '\t.file 1 "M\\303\\274ller/a.cpp"', '\t.loc 1 1 0', '\tret'].join('\n'));
  assert.equal(listing.lines[3].source?.file, 'Müller/a.cpp');
  assert.equal(decodeListing(Buffer.from('; File Müller', 'utf8')), '; File Müller');
  assert.equal(decodeListing(Buffer.from('; File Müller', 'latin1')), '; File Müller');
});

test('leaves string literal symbols alone, which demangle to a useless placeholder', () => {
  assert.deepEqual(mangledSymbols(['\tlea\trcx, OFFSET FLAT:??_C@_03PMGGPEJJ@?$CFd?6@']), []);
});

test('splits symbols into batches that fit a command line', () => {
  assert.deepEqual(batches(['aaaa', 'bbbb', 'cccc'], 10), [['aaaa', 'bbbb'], ['cccc']]);
  assert.deepEqual(batches(['x'.repeat(20), 'y'], 10), [['x'.repeat(20)], ['y']]);
});
