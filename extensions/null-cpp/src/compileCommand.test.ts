import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenizeCommand, compilerFamily, findCompileEntry, buildAsmCommand, resolveListingPath, samePath, wslExec } from './compileCommand';

test('tokenizes a Windows command line with quoted paths and escaped quotes', () => {
  assert.deepEqual(
    tokenizeCommand('C:\\PROGRA~1\\cl.exe  /nologo -DNAME=\\"null\\" -I"C:\\my dir\\inc" -c C:\\p\\a.cpp', 'windows'),
    ['C:\\PROGRA~1\\cl.exe', '/nologo', '-DNAME="null"', '-IC:\\my dir\\inc', '-c', 'C:\\p\\a.cpp']
  );
});

test('tokenizes a POSIX command line', () => {
  assert.deepEqual(
    tokenizeCommand(`/usr/bin/g++ -DA=\\"x\\" -DB='a b' "-I/my dir" -DC="q\\"q" -c a.cpp`, 'posix'),
    ['/usr/bin/g++', '-DA="x"', '-DB=a b', '-I/my dir', '-DC=q"q', '-c', 'a.cpp']
  );
});

test('recognises the compiler family', () => {
  assert.equal(compilerFamily('C:\\x\\cl.exe'), 'msvc');
  assert.equal(compilerFamily('C:/x/clang-cl.EXE'), 'clang-cl');
  assert.equal(compilerFamily('/usr/bin/g++-13'), 'gnu');
  assert.equal(compilerFamily('C:\\LLVM\\bin\\clang++.exe'), 'gnu');
});

test('finds the entry for a source file, ignoring case and slash direction on Windows', () => {
  const entries = [{ directory: 'C:/p/build', file: 'C:/p/src/Main.cpp', command: 'cl' }];
  assert.equal(findCompileEntry(entries, 'c:\\p\\src\\main.cpp'), entries[0]);
  assert.equal(findCompileEntry(entries, 'c:\\p\\src\\main.h'), undefined);
});

test('finds a WSL entry from its Windows path', () => {
  const entries = [{ directory: '/mnt/c/p/build', file: '/mnt/c/p/a.cpp', command: 'g++' }];
  assert.equal(findCompileEntry(entries, 'C:\\p\\a.cpp', 'Ubuntu'), entries[0]);
});

test('keeps Linux paths case-sensitive', () => {
  assert.equal(samePath('/home/u/A.cpp', '/home/u/a.cpp'), false);
});

test('resolves relative listing paths against the compile directory', () => {
  assert.equal(samePath(resolveListingPath('../a.cpp', '/mnt/c/p/build', 'Ubuntu'), 'C:\\p\\a.cpp'), true);
  assert.equal(samePath(resolveListingPath('C:\\p\\a.cpp', 'C:\\p\\build'), 'c:/p/a.cpp'), true);
});

const out = { asmPath: 'T/out.asm', objPath: 'T/out.obj' };

test('GCC/Clang: swaps output and dependency flags for assembly output', () => {
  const cmd = buildAsmCommand(
    {
      directory: '/b',
      file: '/p/a.cpp',
      command: '/usr/bin/g++ -DX -g -O2 -flto=auto -MD -MT a.o -MF a.o.d -o a.o -c /p/a.cpp',
    },
    { ...out, opt: 'preset', isWsl: true }
  );
  assert.equal(cmd.command, '/usr/bin/g++');
  assert.equal(cmd.family, 'gnu');
  assert.deepEqual(cmd.args, [
    '-DX', '-g', '-O2', '/p/a.cpp',
    '-S', '-o', 'T/out.asm', '-g1', '-fno-asynchronous-unwind-tables', '-masm=intel', '-fno-lto',
  ]);
});

test('GCC/Clang: an optimisation override replaces the preset level', () => {
  const cmd = buildAsmCommand(
    { directory: '/b', file: '/p/a.cpp', arguments: ['ccache', 'clang++', '-Og', '-c', '--', '/p/a.cpp'] },
    { ...out, opt: 'O3', isWsl: false }
  );
  assert.equal(cmd.command, 'clang++');
  assert.deepEqual(cmd.args.slice(0, 2), ['-O3', '-S']);
  assert.ok(!cmd.args.includes('-Og'));
  assert.deepEqual(cmd.args.slice(-2), ['--', '/p/a.cpp']);
});

const clLine =
  'C:\\VS\\cl.exe /nologo /TP /DWIN32 /Zi /Ob0 /Od /RTC1 -MDd /FoCMakeFiles\\a.obj /FdCMakeFiles\\t.pdb /FS -c C:\\p\\a.cpp';

test('MSVC: writes a listing and leaves the build folder alone', () => {
  const cmd = buildAsmCommand({ directory: 'C:/p/build', file: 'C:/p/a.cpp', command: clLine }, { ...out, opt: 'preset', isWsl: false });
  assert.equal(cmd.family, 'msvc');
  assert.deepEqual(cmd.args, [
    '/nologo', '/TP', '/DWIN32', '/Ob0', '/Od', '/RTC1', '-MDd', 'C:\\p\\a.cpp',
    '/c', '/FA', '/FaT/out.asm', '/FoT/out.obj',
  ]);
});

test('MSVC: an override drops the runtime checks that conflict with optimisation', () => {
  const cmd = buildAsmCommand({ directory: 'C:/p/build', file: 'C:/p/a.cpp', command: clLine }, { ...out, opt: 'O2', isWsl: false });
  assert.ok(cmd.args.includes('/O2'));
  assert.ok(!cmd.args.some((a) => /^[/-](Od|Ob0|RTC1)$/.test(a)));
  assert.ok(cmd.args.includes('-MDd'));
});

test('clang-cl: asks for an Intel listing with line information, before any "--"', () => {
  const cmd = buildAsmCommand(
    { directory: 'C:/p/build', file: 'C:/p/a.cpp', command: 'clang-cl.exe /Od -flto=thin /Foa.obj /Fdt.pdb -c -- C:\\p\\a.cpp' },
    { ...out, opt: 'O3', isWsl: false }
  );
  assert.equal(cmd.family, 'clang-cl');
  assert.deepEqual(cmd.args, [
    '/clang:-O3', '/c', '/FA', '/Z7', '/clang:-masm=intel', '/FaT/out.asm', '/FoT/out.obj', '--', 'C:\\p\\a.cpp',
  ]);
});

test('WSL: arguments bypass the Linux shell', () => {
  assert.deepEqual(wslExec('/usr/bin/g++', ['-DA="x y"', 'a;b.cpp'], 'Ubuntu', '/mnt/c/p'), {
    command: 'wsl.exe',
    args: ['-d', 'Ubuntu', '--cd', '/mnt/c/p', '--exec', '/usr/bin/g++', '-DA="x y"', 'a;b.cpp'],
  });
});

test('MSVC drivers: includes a precompiled header as text instead of reusing or rewriting it', () => {
  const cmd = buildAsmCommand(
    { directory: 'C:/p/build', file: 'C:/p/a.cpp', command: 'cl.exe /Zi /YuC:/p/pch.hxx /Fpx.pch /FIC:/p/pch.hxx /Ycstdafx.h -c C:\\p\\a.cpp' },
    { ...out, opt: 'preset', isWsl: false }
  );
  assert.ok(!cmd.args.some((a) => /^\/(Yu|Yc|Fp)/.test(a)));
  assert.ok(cmd.args.includes('/FIC:/p/pch.hxx'));
});

test('Clang: drops the precompiled header but keeps the header it stands for', () => {
  const cmd = buildAsmCommand(
    { directory: '/b', file: '/p/a.cpp', command: 'clang++ -Xclang -include-pch -Xclang /b/h.pch -Xclang -include -Xclang /b/h.hxx -c /p/a.cpp' },
    { ...out, opt: 'O2', isWsl: true }
  );
  assert.deepEqual(cmd.args.slice(0, 5), ['-Xclang', '-include', '-Xclang', '/b/h.hxx', '/p/a.cpp']);
});
