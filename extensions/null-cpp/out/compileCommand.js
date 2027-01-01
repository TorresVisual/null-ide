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
Object.defineProperty(exports, "__esModule", { value: true });
exports.tokenizeCommand = tokenizeCommand;
exports.compilerFamily = compilerFamily;
exports.samePath = samePath;
exports.resolveListingPath = resolveListingPath;
exports.findCompileEntry = findCompileEntry;
exports.buildAsmCommand = buildAsmCommand;
exports.wslExec = wslExec;
const path = __importStar(require("node:path"));
const wslPath_1 = require("./wslPath");
function tokenizeWindows(line) {
    const tokens = [];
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
        }
        else if (c === '"') {
            quoted = !quoted;
            started = true;
        }
        else if (!quoted && /\s/.test(c)) {
            if (started) {
                tokens.push(current);
            }
            current = '';
            started = false;
        }
        else {
            current += c;
            started = true;
        }
    }
    if (started) {
        tokens.push(current);
    }
    return tokens;
}
function tokenizePosix(line) {
    const tokens = [];
    let current = '';
    let started = false;
    let quote = '';
    for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (c === '\\' && quote !== "'" && (quote === '' || /["\\$`]/.test(line[i + 1] ?? ''))) {
            current += line[++i] ?? '';
            started = true;
        }
        else if (quote) {
            if (c === quote) {
                quote = '';
            }
            else {
                current += c;
            }
        }
        else if (c === '"' || c === "'") {
            quote = c;
            started = true;
        }
        else if (/\s/.test(c)) {
            if (started) {
                tokens.push(current);
            }
            current = '';
            started = false;
        }
        else {
            current += c;
            started = true;
        }
    }
    if (started) {
        tokens.push(current);
    }
    return tokens;
}
function tokenizeCommand(line, style) {
    return style === 'windows' ? tokenizeWindows(line) : tokenizePosix(line);
}
function compilerFamily(compiler) {
    const name = (compiler.split(/[\\/]/).pop() ?? '').toLowerCase().replace(/\.exe$/, '');
    if (name === 'cl') {
        return 'msvc';
    }
    return name === 'clang-cl' ? 'clang-cl' : 'gnu';
}
function normalizePath(p) {
    const forward = path.posix.normalize(p.replace(/\\/g, '/'));
    // Windows drive and UNC paths compare case-insensitively.
    return /^[a-z]:|^\\\\/i.test(p) ? forward.toLowerCase() : forward;
}
function samePath(a, b) {
    return normalizePath(a) === normalizePath(b);
}
/** Resolves a path named by a compile entry or a listing to one the extension host can open. */
function resolveListingPath(file, directory, distro) {
    const absolute = /^([a-z]:|[\\/])/i.test(file) ? file : `${directory}/${file}`;
    return distro && absolute.startsWith('/') ? (0, wslPath_1.fromWslPath)(path.posix.normalize(absolute), distro) : absolute;
}
function findCompileEntry(entries, sourcePath, distro) {
    return entries.find((e) => samePath(resolveListingPath(e.file, e.directory, distro), sourcePath));
}
const LAUNCHERS = /(^|[\\/])(ccache|sccache|distcc)(\.exe)?$/i;
function gnuArgs(args, opt) {
    const kept = [];
    for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-Xclang' && args[i + 1] === '-include-pch') {
            i += 3;
        }
        else if (a === '-o' || a === '-MF' || a === '-MT' || a === '-MQ' || a === '-include-pch') {
            i++;
        }
        else if (!/^(-c|-o.+|-M|-MM|-MD|-MMD|-MP|-flto.*|-gsplit-dwarf)$/.test(a) && !(opt !== 'preset' && /^-O/.test(a))) {
            kept.push(a);
        }
    }
    return kept;
}
const MSVC_OPT = {
    O0: ['/Od'],
    O1: ['/O1'],
    O2: ['/O2'],
    O3: ['/O2', '/Ob3'],
};
const CLANG_CL_OPT = {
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
function buildAsmCommand(entry, options) {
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
    let kept;
    let added;
    if (family === 'gnu') {
        kept = gnuArgs(flags, opt);
        added = [
            ...(opt === 'preset' ? [] : [`-${opt}`]),
            '-S', '-o', asmPath, '-g1', '-fno-asynchronous-unwind-tables', '-masm=intel', '-fno-lto',
        ];
    }
    else {
        kept = flags.filter((a) => !MSVC_DROP.test(a) && !(opt !== 'preset' && MSVC_OPT_FLAGS.test(a)));
        const level = opt === 'preset' ? [] : (family === 'msvc' ? MSVC_OPT : CLANG_CL_OPT)[opt];
        // clang-cl has no "; Line N" listing; its `.cv_loc` directives need debug info (`/Z7`).
        const listing = family === 'msvc' ? ['/FA'] : ['/FA', '/Z7', '/clang:-masm=intel'];
        added = [...level, '/c', ...listing, `/Fa${asmPath}`, `/Fo${objPath}`];
    }
    return { command, args: [...kept, ...added, ...inputs], family };
}
/** `--exec`, not `--`: the latter hands the line to the distro's shell, which would expand the arguments. */
function wslExec(command, args, distro, cwd) {
    return { command: 'wsl.exe', args: ['-d', distro, ...(cwd ? ['--cd', cwd] : []), '--exec', command, ...args] };
}
//# sourceMappingURL=compileCommand.js.map