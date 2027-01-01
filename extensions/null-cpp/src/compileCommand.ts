import * as path from 'node:path';
import { fromWslPath } from './wslPath';

/** Turns a `compile_commands.json` entry into the same compile, but emitting assembly. */

export interface CompileEntry {
  directory: string;
  file: string;
  command?: string;
  arguments?: string[];
}

export type CompilerFamily = 'gnu' | 'msvc' | 'clang-cl';
export type OptLevel = 'preset' | 'O0' | 'O1' | 'O2' | 'O3';

export interface AsmCommandOptions {
  /** Where the listing goes, as the compiler sees it. */
  asmPath: string;
  /** Object file for the MSVC-style drivers, which cannot emit a listing without one. */
  objPath: string;
  opt: OptLevel;
  isWsl: boolean;
}

export interface AsmCommand {
  command: string;
  args: string[];
  family: CompilerFamily;
}

function tokenizeWindows(line: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let started = false;
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '\\') {
      let count = 1;
      while (line[i + count] === '\\') {
        count++;
      }
      const beforeQuote = line[i + count] === '"';
      current += '\\'.repeat(beforeQuote ? Math.floor(count / 2) : count);
      started = true;
      i += count - 1;
      if (beforeQuote && count % 2 === 1) {
        current += '"';
        i++;
      }
    } else if (c === '"') {
      quoted = !quoted;
      started = true;
    } else if (!quoted && /\s/.test(c)) {
      if (started) {
        tokens.push(current);
      }
      current = '';
      started = false;
    } else {
      current += c;
      started = true;
    }
  }
  if (started) {
    tokens.push(current);
  }
  return tokens;
}

function tokenizePosix(line: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let started = false;
  let quote = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '\\' && quote !== "'" && (quote === '' || /["\\$`]/.test(line[i + 1] ?? ''))) {
      current += line[++i] ?? '';
      started = true;
    } else if (quote) {
      if (c === quote) {
        quote = '';
      } else {
        current += c;
      }
    } else if (c === '"' || c === "'") {
      quote = c;
      started = true;
    } else if (/\s/.test(c)) {
      if (started) {
        tokens.push(current);
      }
      current = '';
      started = false;
    } else {
      current += c;
      started = true;
    }
  }
  if (started) {
    tokens.push(current);
  }
  return tokens;
}

export function tokenizeCommand(line: string, style: 'windows' | 'posix'): string[] {
  return style === 'windows' ? tokenizeWindows(line) : tokenizePosix(line);
}

export function compilerFamily(compiler: string): CompilerFamily {
  const name = (compiler.split(/[\\/]/).pop() ?? '').toLowerCase().replace(/\.exe$/, '');
  if (name === 'cl') {
    return 'msvc';
  }
  return name === 'clang-cl' ? 'clang-cl' : 'gnu';
}

function normalizePath(p: string): string {
  const forward = path.posix.normalize(p.replace(/\\/g, '/'));
  // Windows drive and UNC paths compare case-insensitively.
  return /^[a-z]:|^\\\\/i.test(p) ? forward.toLowerCase() : forward;
}

export function samePath(a: string, b: string): boolean {
  return normalizePath(a) === normalizePath(b);
}

/** Resolves a path named by a compile entry or a listing to one the extension host can open. */
export function resolveListingPath(file: string, directory: string, distro?: string): string {
  const absolute = /^([a-z]:|[\\/])/i.test(file) ? file : `${directory}/${file}`;
  return distro && absolute.startsWith('/') ? fromWslPath(path.posix.normalize(absolute), distro) : absolute;
}

export function findCompileEntry(entries: CompileEntry[], sourcePath: string, distro?: string): CompileEntry | undefined {
  return entries.find((e) => samePath(resolveListingPath(e.file, e.directory, distro), sourcePath));
}

const LAUNCHERS = /(^|[\\/])(ccache|sccache|distcc)(\.exe)?$/i;

function gnuArgs(args: string[], opt: OptLevel): string[] {
  const kept: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-Xclang' && args[i + 1] === '-include-pch') {
      i += 3;
    } else if (a === '-o' || a === '-MF' || a === '-MT' || a === '-MQ' || a === '-include-pch') {
      i++;
    } else if (!/^(-c|-o.+|-M|-MM|-MD|-MMD|-MP|-flto.*|-gsplit-dwarf)$/.test(a) && !(opt !== 'preset' && /^-O/.test(a))) {
      kept.push(a);
    }
  }
  return kept;
}

const MSVC_OPT: Record<Exclude<OptLevel, 'preset'>, string[]> = {
  O0: ['/Od'],
  O1: ['/O1'],
  O2: ['/O2'],
  O3: ['/O2', '/Ob3'],
};
const CLANG_CL_OPT: Record<Exclude<OptLevel, 'preset'>, string[]> = {
  O0: ['/Od'],
  O1: ['/O1'],
  O2: ['/O2'],
  O3: ['/clang:-O3'],
};

// Outputs (object, listing, program database), link-time code generation, which emits no assembly,
// and precompiled headers: one built with other flags is an error, and `/Yc` would overwrite it.
// CMake also passes the header with `/FI`, which includes it as text.
const MSVC_DROP = /^([/-](c|Fo.*|Fa.*|FA.*|Fd.*|Fe.*|Fp.*|Yu.*|Yc.*|FS|Zi|ZI|GL)|-flto.*)$/;
// `/RTC1`, which Debug presets pass, is an error together with `/O2`.
const MSVC_OPT_FLAGS = /^([/-](O[12bdxstyig]\w*|RTC\w+)|\/clang:-O.*)$/;

export function buildAsmCommand(entry: CompileEntry, options: AsmCommandOptions): AsmCommand {
  let argv = entry.arguments ?? tokenizeCommand(entry.command ?? '', options.isWsl || entry.directory.startsWith('/') ? 'posix' : 'windows');
  if (LAUNCHERS.test(argv[0] ?? '')) {
    argv = argv.slice(1);
  }
  const [command, ...rest] = argv;
  if (!command) {
    throw new Error(`The compile_commands.json entry for "${entry.file}" has no command.`);
  }
  const family = compilerFamily(command);
  const { asmPath, objPath, opt } = options;

  // Everything after "--" is an input file, so new flags go before it.
  const end = rest.indexOf('--');
  const flags = end < 0 ? rest : rest.slice(0, end);
  const inputs = end < 0 ? [] : rest.slice(end);

  let kept: string[];
  let added: string[];
  if (family === 'gnu') {
    kept = gnuArgs(flags, opt);
    added = [
      ...(opt === 'preset' ? [] : [`-${opt}`]),
      '-S', '-o', asmPath, '-g1', '-fno-asynchronous-unwind-tables', '-masm=intel', '-fno-lto',
    ];
  } else {
    kept = flags.filter((a) => !MSVC_DROP.test(a) && !(opt !== 'preset' && MSVC_OPT_FLAGS.test(a)));
    const level = opt === 'preset' ? [] : (family === 'msvc' ? MSVC_OPT : CLANG_CL_OPT)[opt];
    // clang-cl has no "; Line N" listing; its `.cv_loc` directives need debug info (`/Z7`).
    const listing = family === 'msvc' ? ['/FA'] : ['/FA', '/Z7', '/clang:-masm=intel'];
    added = [...level, '/c', ...listing, `/Fa${asmPath}`, `/Fo${objPath}`];
  }
  return { command, args: [...kept, ...added, ...inputs], family };
}

/** `--exec`, not `--`: the latter hands the line to the distro's shell, which would expand the arguments. */
export function wslExec(command: string, args: string[], distro: string, cwd?: string): { command: string; args: string[] } {
  return { command: 'wsl.exe', args: ['-d', distro, ...(cwd ? ['--cd', cwd] : []), '--exec', command, ...args] };
}
