"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// Fixtures in testdata/ are real compiler output for main.cpp (twice() lives in util.h):
//   4-7  template square, 9-18 pick (switch), 20-27 main
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const fs = __importStar(require("node:fs"));
const path = __importStar(require("node:path"));
const asmListing_1 = require("./asmListing");
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'src', 'testdata', name), 'utf8').replaceAll('\r\n', '\n');
const isMain = (file) => /main\.cpp$/.test(file);
const isOwn = (file) => /first\.cpp$/.test(file);
const PICK = { start: 9, end: 18 };
const LISTINGS = [
    ['gcc -O0', (0, asmListing_1.parseGnuAsm)(read('gcc-O0.s'))],
    ['gcc -O2', (0, asmListing_1.parseGnuAsm)(read('gcc-O2.s'))],
    ['clang-cl', (0, asmListing_1.parseGnuAsm)(read('clangcl-O0.asm'))],
    ['cl /Od', (0, asmListing_1.parseMsvcListing)(read('msvc-O0.asm'))],
    ['cl /O2', (0, asmListing_1.parseMsvcListing)(read('msvc-O2.asm'))],
];
for (const [name, listing] of LISTINGS) {
    (0, node_test_1.test)(`${name}: shows only the chosen function, mapped to its source lines`, () => {
        const view = (0, asmListing_1.selectAsm)(listing, { isSource: isMain, range: PICK });
        const text = view.lines.join('\n');
        strict_1.default.match(view.lines[0], /pick/);
        strict_1.default.doesNotMatch(text, /^(_Z4mainv|main)\b/m);
        strict_1.default.doesNotMatch(text, /__local_stdio_printf_options|^printf/m);
        strict_1.default.equal(view.sourceLines.length, view.lines.length);
        const mapped = view.sourceLines.filter((l) => l !== undefined);
        strict_1.default.ok(mapped.length > 0);
        strict_1.default.ok(mapped.every((l) => l >= PICK.start && l <= PICK.end), `mapped outside pick: ${mapped.join(',')}`);
    });
    (0, node_test_1.test)(`${name}: hides directives and comment lines`, () => {
        const view = (0, asmListing_1.selectAsm)(listing, { isSource: isMain, range: { start: 20, end: 27 } });
        strict_1.default.match(view.lines[0], /^main\b/);
        for (const line of view.lines) {
            strict_1.default.doesNotMatch(line, /^\s*(\.(cfi|loc|cv_|file|section|seh|p2align|text|def)|[;#]|INCLUDE|_TEXT)/);
        }
    });
}
const gcc = LISTINGS[0][1];
const msvc = LISTINGS[3][1];
(0, node_test_1.test)('maps an instruction to the line that produced it', () => {
    for (const [listing, instruction] of [[gcc, /mov\s+eax, 23/], [msvc, /mov\s+eax, 23/]]) {
        const view = (0, asmListing_1.selectAsm)(listing, { isSource: isMain, range: PICK });
        strict_1.default.equal(view.sourceLines[view.lines.findIndex((l) => instruction.test(l))], 12);
    }
});
(0, node_test_1.test)('keeps labels that are used, with the jump table that names them, and drops the rest', () => {
    const text = (0, asmListing_1.selectAsm)(gcc, { isSource: isMain, range: PICK }).lines.join('\n');
    strict_1.default.match(text, /^\.L6:$/m);
    strict_1.default.match(text, /\.long\s+\.L10-\.L6/);
    strict_1.default.match(text, /^\.L10:$/m);
    strict_1.default.doesNotMatch(text, /^\.LFB\d+:/m);
});
(0, node_test_1.test)('code inlined from a header stays in the function but has no source line', () => {
    for (const [, listing] of [LISTINGS[1], LISTINGS[4]]) {
        const view = (0, asmListing_1.selectAsm)(listing, { isSource: isMain, range: PICK });
        const lea = view.lines.findIndex((l) => /lea\s+eax, (DWORD PTR )?\[r(di|cx)\+r(di|cx)\]/.test(l));
        strict_1.default.ok(lea > 0);
        strict_1.default.equal(view.sourceLines[lea], undefined);
    }
});
(0, node_test_1.test)('a selection shows only the instructions of the selected lines', () => {
    const view = (0, asmListing_1.selectAsm)(gcc, { isSource: isMain, range: PICK, selection: { start: 12, end: 13 } });
    const mapped = new Set(view.sourceLines.filter((l) => l !== undefined));
    strict_1.default.deepEqual([...mapped].sort(), [12, 13]);
    strict_1.default.match(view.lines.join('\n'), /mov\s+eax, 37/);
    strict_1.default.doesNotMatch(view.lines.join('\n'), /mov\s+eax, 11|push\s+rbp/);
});
(0, node_test_1.test)('without a range every function of the file is shown, and no header functions', () => {
    const text = (0, asmListing_1.selectAsm)(gcc, { isSource: isMain }).lines.join('\n');
    strict_1.default.match(text, /^_Z4picki:/m);
    strict_1.default.match(text, /^main:/m);
    strict_1.default.match(text, /^_Z6squareIiET_S0_:/m);
    strict_1.default.doesNotMatch(text, /^_Z5twicei:/m);
});
(0, node_test_1.test)('raw shows the whole listing and still maps lines', () => {
    const view = (0, asmListing_1.selectAsm)(gcc, { isSource: isMain, range: PICK, raw: true });
    strict_1.default.equal(view.lines.join('\n'), read('gcc-O0.s').trimEnd());
    strict_1.default.equal(view.sourceLines[view.lines.findIndex((l) => /mov\s+eax, 23/.test(l))], 12);
});
(0, node_test_1.test)('finds mangled names and replaces them with demangled ones', () => {
    const lines = ['_Z6squarei:', '\tcall\t_Z6squarei', '\tcall\t"?pick@@YAHH@Z"', 'f\t?pick@@YAHH@Z'];
    strict_1.default.deepEqual((0, asmListing_1.mangledSymbols)(lines), ['_Z6squarei', '?pick@@YAHH@Z']);
    const names = new Map([['_Z6squarei', 'square(int)'], ['?pick@@YAHH@Z', 'int pick(int)']]);
    strict_1.default.deepEqual((0, asmListing_1.applyDemangled)(lines, names), ['square(int):', '\tcall\tsquare(int)', '\tcall\tint pick(int)', 'f\tint pick(int)']);
});
const SYMBOLS = [
    { name: 'Box', start: 1, end: 20, isFunction: false },
    { name: 'size', start: 3, end: 5, isFunction: true },
    { name: 'size', start: 8, end: 10, isFunction: true },
    { name: 'outer', start: 22, end: 40, isFunction: true },
    { name: 'inner', start: 25, end: 27, isFunction: true },
];
(0, node_test_1.test)('finds the innermost function around a line', () => {
    strict_1.default.equal((0, asmListing_1.functionAt)(SYMBOLS, 26)?.name, 'inner');
    strict_1.default.equal((0, asmListing_1.functionAt)(SYMBOLS, 30)?.name, 'outer');
    strict_1.default.equal((0, asmListing_1.functionAt)(SYMBOLS, 15), undefined);
});
(0, node_test_1.test)('finds a function again after lines moved, by name and nearest position', () => {
    strict_1.default.equal((0, asmListing_1.functionNamed)(SYMBOLS, 'size', 9)?.start, 8);
    strict_1.default.equal((0, asmListing_1.functionNamed)(SYMBOLS, 'size', 2)?.start, 3);
    strict_1.default.equal((0, asmListing_1.functionNamed)(SYMBOLS, 'gone', 2), undefined);
});
const ofFile = (name) => (file) => file === name;
(0, node_test_1.test)('clang DWARF: joins the directory and name of a .file directive', () => {
    const listing = (0, asmListing_1.parseGnuAsm)(read('clang-O0-split.s'));
    const view = (0, asmListing_1.selectAsm)(listing, { isSource: ofFile('/mnt/c/proj/src/main.cpp'), range: PICK });
    strict_1.default.match(view.lines[0] ?? '', /pick/);
});
(0, node_test_1.test)('appends the data that shown code refers to, wherever the compiler put it', () => {
    const clang = (0, asmListing_1.selectAsm)((0, asmListing_1.parseGnuAsm)(read('clang-O0-split.s')), { isSource: ofFile('/mnt/c/proj/src/main.cpp'), range: PICK });
    const text = clang.lines.join('\n');
    strict_1.default.match(text, /^\.LJTI0_0:/m);
    strict_1.default.match(text, /\.long\s+\.LBB0_\d+-\.LJTI0_0/);
    // The labels the table jumps to are therefore used.
    strict_1.default.match(text, /^\.LBB0_1:/m);
    const gccO2 = (0, asmListing_1.selectAsm)(LISTINGS[1][1], { isSource: isMain, range: PICK }).lines.join('\n');
    strict_1.default.match(gccO2, /^CSWTCH\.3:\n\s+\.long\s+11/m);
});
(0, node_test_1.test)('a function that starts with code inlined from a header is still shown', () => {
    const view = (0, asmListing_1.selectAsm)((0, asmListing_1.parseGnuAsm)(read('clangcl-O2-inline.asm')), { isSource: isOwn, range: { start: 3, end: 5 } });
    strict_1.default.match(view.lines[0] ?? '', /first/);
});
(0, node_test_1.test)('a function is placed by where it is declared, not by code inlined into it from further down', () => {
    const listing = (0, asmListing_1.parseGnuAsm)(['f:', '\t.file 1 "a.cpp"', '\t.loc 1 3 0', '\tpush\trbp', '\t.loc 1 30 0', '\tinc\teax', '\t.loc 1 4 0', '\tret', '.Lfunc_end0:'].join('\n'));
    const options = { isSource: ofFile('a.cpp') };
    strict_1.default.equal((0, asmListing_1.selectAsm)(listing, { ...options, range: { start: 3, end: 5 } }).lines[0], 'f:');
    strict_1.default.deepEqual((0, asmListing_1.selectAsm)(listing, { ...options, range: { start: 29, end: 31 } }).lines, []);
});
(0, node_test_1.test)('decodes non-ASCII paths from octal escapes and from an ANSI listing', () => {
    const listing = (0, asmListing_1.parseGnuAsm)(['f:', '\t.file 1 "M\\303\\274ller/a.cpp"', '\t.loc 1 1 0', '\tret'].join('\n'));
    strict_1.default.equal(listing.lines[3].source?.file, 'Müller/a.cpp');
    strict_1.default.equal((0, asmListing_1.decodeListing)(Buffer.from('; File Müller', 'utf8')), '; File Müller');
    strict_1.default.equal((0, asmListing_1.decodeListing)(Buffer.from('; File Müller', 'latin1')), '; File Müller');
});
(0, node_test_1.test)('leaves string literal symbols alone, which demangle to a useless placeholder', () => {
    strict_1.default.deepEqual((0, asmListing_1.mangledSymbols)(['\tlea\trcx, OFFSET FLAT:??_C@_03PMGGPEJJ@?$CFd?6@']), []);
});
(0, node_test_1.test)('splits symbols into batches that fit a command line', () => {
    strict_1.default.deepEqual((0, asmListing_1.batches)(['aaaa', 'bbbb', 'cccc'], 10), [['aaaa', 'bbbb'], ['cccc']]);
    strict_1.default.deepEqual((0, asmListing_1.batches)(['x'.repeat(20), 'y'], 10), [['x'.repeat(20)], ['y']]);
});
//# sourceMappingURL=asmListing.test.js.map