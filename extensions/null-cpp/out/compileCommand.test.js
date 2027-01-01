"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const compileCommand_1 = require("./compileCommand");
(0, node_test_1.test)('tokenizes a Windows command line with quoted paths and escaped quotes', () => {
    strict_1.default.deepEqual((0, compileCommand_1.tokenizeCommand)('C:\\PROGRA~1\\cl.exe  /nologo -DNAME=\\"null\\" -I"C:\\my dir\\inc" -c C:\\p\\a.cpp', 'windows'), ['C:\\PROGRA~1\\cl.exe', '/nologo', '-DNAME="null"', '-IC:\\my dir\\inc', '-c', 'C:\\p\\a.cpp']);
});
(0, node_test_1.test)('tokenizes a POSIX command line', () => {
    strict_1.default.deepEqual((0, compileCommand_1.tokenizeCommand)(`/usr/bin/g++ -DA=\\"x\\" -DB='a b' "-I/my dir" -DC="q\\"q" -c a.cpp`, 'posix'), ['/usr/bin/g++', '-DA="x"', '-DB=a b', '-I/my dir', '-DC=q"q', '-c', 'a.cpp']);
});
(0, node_test_1.test)('recognises the compiler family', () => {
    strict_1.default.equal((0, compileCommand_1.compilerFamily)('C:\\x\\cl.exe'), 'msvc');
    strict_1.default.equal((0, compileCommand_1.compilerFamily)('C:/x/clang-cl.EXE'), 'clang-cl');
    strict_1.default.equal((0, compileCommand_1.compilerFamily)('/usr/bin/g++-13'), 'gnu');
    strict_1.default.equal((0, compileCommand_1.compilerFamily)('C:\\LLVM\\bin\\clang++.exe'), 'gnu');
});
(0, node_test_1.test)('finds the entry for a source file, ignoring case and slash direction on Windows', () => {
    const entries = [{ directory: 'C:/p/build', file: 'C:/p/src/Main.cpp', command: 'cl' }];
    strict_1.default.equal((0, compileCommand_1.findCompileEntry)(entries, 'c:\\p\\src\\main.cpp'), entries[0]);
    strict_1.default.equal((0, compileCommand_1.findCompileEntry)(entries, 'c:\\p\\src\\main.h'), undefined);
});
(0, node_test_1.test)('finds a WSL entry from its Windows path', () => {
    const entries = [{ directory: '/mnt/c/p/build', file: '/mnt/c/p/a.cpp', command: 'g++' }];
    strict_1.default.equal((0, compileCommand_1.findCompileEntry)(entries, 'C:\\p\\a.cpp', 'Ubuntu'), entries[0]);
});
(0, node_test_1.test)('keeps Linux paths case-sensitive', () => {
    strict_1.default.equal((0, compileCommand_1.samePath)('/home/u/A.cpp', '/home/u/a.cpp'), false);
});
(0, node_test_1.test)('resolves relative listing paths against the compile directory', () => {
    strict_1.default.equal((0, compileCommand_1.samePath)((0, compileCommand_1.resolveListingPath)('../a.cpp', '/mnt/c/p/build', 'Ubuntu'), 'C:\\p\\a.cpp'), true);
    strict_1.default.equal((0, compileCommand_1.samePath)((0, compileCommand_1.resolveListingPath)('C:\\p\\a.cpp', 'C:\\p\\build'), 'c:/p/a.cpp'), true);
});
const out = { asmPath: 'T/out.asm', objPath: 'T/out.obj' };
(0, node_test_1.test)('GCC/Clang: swaps output and dependency flags for assembly output', () => {
    const cmd = (0, compileCommand_1.buildAsmCommand)({
        directory: '/b',
        file: '/p/a.cpp',
        command: '/usr/bin/g++ -DX -g -O2 -flto=auto -MD -MT a.o -MF a.o.d -o a.o -c /p/a.cpp',
    }, { ...out, opt: 'preset', isWsl: true });
    strict_1.default.equal(cmd.command, '/usr/bin/g++');
    strict_1.default.equal(cmd.family, 'gnu');
    strict_1.default.deepEqual(cmd.args, [
        '-DX', '-g', '-O2', '/p/a.cpp',
        '-S', '-o', 'T/out.asm', '-g1', '-fno-asynchronous-unwind-tables', '-masm=intel', '-fno-lto',
    ]);
});
(0, node_test_1.test)('GCC/Clang: an optimisation override replaces the preset level', () => {
    const cmd = (0, compileCommand_1.buildAsmCommand)({ directory: '/b', file: '/p/a.cpp', arguments: ['ccache', 'clang++', '-Og', '-c', '--', '/p/a.cpp'] }, { ...out, opt: 'O3', isWsl: false });
    strict_1.default.equal(cmd.command, 'clang++');
    strict_1.default.deepEqual(cmd.args.slice(0, 2), ['-O3', '-S']);
    strict_1.default.ok(!cmd.args.includes('-Og'));
    strict_1.default.deepEqual(cmd.args.slice(-2), ['--', '/p/a.cpp']);
});
const clLine = 'C:\\VS\\cl.exe /nologo /TP /DWIN32 /Zi /Ob0 /Od /RTC1 -MDd /FoCMakeFiles\\a.obj /FdCMakeFiles\\t.pdb /FS -c C:\\p\\a.cpp';
(0, node_test_1.test)('MSVC: writes a listing and leaves the build folder alone', () => {
    const cmd = (0, compileCommand_1.buildAsmCommand)({ directory: 'C:/p/build', file: 'C:/p/a.cpp', command: clLine }, { ...out, opt: 'preset', isWsl: false });
    strict_1.default.equal(cmd.family, 'msvc');
    strict_1.default.deepEqual(cmd.args, [
        '/nologo', '/TP', '/DWIN32', '/Ob0', '/Od', '/RTC1', '-MDd', 'C:\\p\\a.cpp',
        '/c', '/FA', '/FaT/out.asm', '/FoT/out.obj',
    ]);
});
(0, node_test_1.test)('MSVC: an override drops the runtime checks that conflict with optimisation', () => {
    const cmd = (0, compileCommand_1.buildAsmCommand)({ directory: 'C:/p/build', file: 'C:/p/a.cpp', command: clLine }, { ...out, opt: 'O2', isWsl: false });
    strict_1.default.ok(cmd.args.includes('/O2'));
    strict_1.default.ok(!cmd.args.some((a) => /^[/-](Od|Ob0|RTC1)$/.test(a)));
    strict_1.default.ok(cmd.args.includes('-MDd'));
});
(0, node_test_1.test)('clang-cl: asks for an Intel listing with line information, before any "--"', () => {
    const cmd = (0, compileCommand_1.buildAsmCommand)({ directory: 'C:/p/build', file: 'C:/p/a.cpp', command: 'clang-cl.exe /Od -flto=thin /Foa.obj /Fdt.pdb -c -- C:\\p\\a.cpp' }, { ...out, opt: 'O3', isWsl: false });
    strict_1.default.equal(cmd.family, 'clang-cl');
    strict_1.default.deepEqual(cmd.args, [
        '/clang:-O3', '/c', '/FA', '/Z7', '/clang:-masm=intel', '/FaT/out.asm', '/FoT/out.obj', '--', 'C:\\p\\a.cpp',
    ]);
});
(0, node_test_1.test)('WSL: arguments bypass the Linux shell', () => {
    strict_1.default.deepEqual((0, compileCommand_1.wslExec)('/usr/bin/g++', ['-DA="x y"', 'a;b.cpp'], 'Ubuntu', '/mnt/c/p'), {
        command: 'wsl.exe',
        args: ['-d', 'Ubuntu', '--cd', '/mnt/c/p', '--exec', '/usr/bin/g++', '-DA="x y"', 'a;b.cpp'],
    });
});
(0, node_test_1.test)('MSVC drivers: includes a precompiled header as text instead of reusing or rewriting it', () => {
    const cmd = (0, compileCommand_1.buildAsmCommand)({ directory: 'C:/p/build', file: 'C:/p/a.cpp', command: 'cl.exe /Zi /YuC:/p/pch.hxx /Fpx.pch /FIC:/p/pch.hxx /Ycstdafx.h -c C:\\p\\a.cpp' }, { ...out, opt: 'preset', isWsl: false });
    strict_1.default.ok(!cmd.args.some((a) => /^\/(Yu|Yc|Fp)/.test(a)));
    strict_1.default.ok(cmd.args.includes('/FIC:/p/pch.hxx'));
});
(0, node_test_1.test)('Clang: drops the precompiled header but keeps the header it stands for', () => {
    const cmd = (0, compileCommand_1.buildAsmCommand)({ directory: '/b', file: '/p/a.cpp', command: 'clang++ -Xclang -include-pch -Xclang /b/h.pch -Xclang -include -Xclang /b/h.hxx -c /p/a.cpp' }, { ...out, opt: 'O2', isWsl: true });
    strict_1.default.deepEqual(cmd.args.slice(0, 5), ['-Xclang', '-include', '-Xclang', '/b/h.hxx', '/p/a.cpp']);
});
//# sourceMappingURL=compileCommand.test.js.map