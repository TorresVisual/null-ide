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
exports.registerAssemblyView = registerAssemblyView;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("node:path"));
const os = __importStar(require("node:os"));
const fs = __importStar(require("node:fs/promises"));
const node_child_process_1 = require("node:child_process");
const asmListing_1 = require("./asmListing");
const compileCommand_1 = require("./compileCommand");
const cmakeToolbar_1 = require("./cmakeToolbar");
const cppLanguage_1 = require("./cppLanguage");
const singleFileCompileArgs_1 = require("./singleFileCompileArgs");
const toolchainRegistry = __importStar(require("./toolchainRegistry"));
const wslPath_1 = require("./wslPath");
const SCHEME = 'null-asm';
const sessions = new Map();
const changed = new vscode.EventEmitter();
let output;
let highlight;
function showMessage(session, message) {
    session.view = { lines: message.split('\n').map((l) => `; ${l}`), sourceLines: [] };
    session.text = session.view.lines.join('\n');
    changed.fire(session.uri);
}
function exec(command, args, options) {
    return new Promise((resolve) => {
        (0, node_child_process_1.execFile)(command, args, { ...options, timeout: 120_000, maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
            resolve({ ok: !error, output: `${stdout}${stderr}${error && !stderr && !stdout ? error.message : ''}` });
        });
    });
}
/** Runs the compiler's demangler over `symbols`; those it cannot decode stay as they are. */
function demangler(compiler, distro, msvcBin, tempDir) {
    return async (symbols) => {
        const names = new Map();
        const add = (batch, text) => {
            const decoded = text.trimEnd().split(/\r?\n/);
            if (decoded.length === batch.length) {
                batch.forEach((symbol, i) => names.set(symbol, decoded[i]));
            }
        };
        const itanium = symbols.filter((s) => s.startsWith('_Z'));
        const beside = path.join(path.dirname(compiler), 'llvm-cxxfilt.exe');
        const candidates = distro ? ['c++filt'] : [beside, 'llvm-cxxfilt', 'c++filt'];
        for (const batch of (0, asmListing_1.batches)(itanium, 8000)) {
            for (const candidate of candidates) {
                const run = distro ? (0, compileCommand_1.wslExec)(candidate, batch, distro) : { command: candidate, args: batch };
                const result = await exec(run.command, run.args, {});
                if (result.ok) {
                    add(batch, result.output);
                    break;
                }
            }
        }
        const microsoft = symbols.filter((s) => s.startsWith('?'));
        if (microsoft.length > 0 && msvcBin) {
            const dir = await tempDir();
            try {
                const list = path.join(dir, 'symbols.txt');
                await fs.writeFile(list, `${microsoft.join('\n')}\n`);
                const result = await exec(path.join(msvcBin, 'undname.exe'), [list], {});
                if (result.ok) {
                    add(microsoft, result.output);
                }
            }
            finally {
                await fs.rm(dir, { recursive: true, force: true });
            }
        }
        return names;
    };
}
const makeTempDir = () => fs.mkdtemp(path.join(os.tmpdir(), 'null-asm-'));
/** Compiles the session's source with the active preset's command, or says why it cannot. */
async function compile(context, session) {
    const build = (0, cmakeToolbar_1.activeBuild)(context);
    if (!build) {
        return 'No CMake preset is selected. Select and configure one, then save the source file.';
    }
    const { preset, toolchain: presetToolchain } = build;
    const toolchains = toolchainRegistry.list();
    const distro = preset.isWsl && process.platform === 'win32' ? presetToolchain?.wslDistro : undefined;
    if (preset.isWsl && process.platform === 'win32' && !distro) {
        return `No WSL toolchain detected for preset "${preset.displayName}".`;
    }
    let entries;
    const database = path.join(preset.binaryDir, 'compile_commands.json');
    try {
        entries = JSON.parse(await fs.readFile(database, 'utf8'));
    }
    catch {
        return (`No compile commands: ${database} is missing or unreadable.\n` +
            'Configure the preset with CMAKE_EXPORT_COMPILE_COMMANDS=ON. Visual Studio generators never write\n' +
            'this file: use a Ninja or Makefiles preset.');
    }
    const sourcePath = session.source.fsPath;
    const entry = (0, compileCommand_1.findCompileEntry)(entries, sourcePath, distro);
    if (!entry) {
        return (0, singleFileCompileArgs_1.isHeaderFile)(sourcePath)
            ? `${path.basename(sourcePath)} is a header: it has no compile command of its own.\nShow the assembly from a source file that includes it.`
            : `${path.basename(sourcePath)} has no compile command in preset "${preset.displayName}".\nAdd it to a target and configure again.`;
    }
    // cl, clang-cl and Windows clang all need the Visual Studio environment.
    const msvc = presetToolchain?.kind === 'msvc' ? presetToolchain : toolchains.find((t) => t.kind === 'msvc');
    const msvcEnv = !preset.isWsl && msvc ? await toolchainRegistry.getMsvcDevEnvironment(msvc) : undefined;
    const dir = await makeTempDir();
    try {
        const asmPath = path.join(dir, 'out.asm');
        const command = (0, compileCommand_1.buildAsmCommand)(entry, {
            asmPath: distro ? (0, wslPath_1.toWslPath)(asmPath) : asmPath,
            objPath: path.join(dir, 'out.obj'),
            opt: session.opt,
            isWsl: preset.isWsl,
        });
        const run = distro
            ? (0, compileCommand_1.wslExec)(command.command, command.args, distro, entry.directory)
            : { command: command.command, args: command.args };
        output.appendLine(`> ${run.command} ${run.args.join(' ')}`);
        const result = await exec(run.command, run.args, {
            cwd: distro ? undefined : entry.directory,
            env: msvcEnv ? { ...process.env, ...msvcEnv } : undefined,
        });
        output.appendLine(result.output);
        if (!result.ok) {
            return `Compilation failed:\n${result.output.trim()}`;
        }
        const text = (0, asmListing_1.decodeListing)(await fs.readFile(asmPath));
        return {
            listing: command.family === 'msvc' ? (0, asmListing_1.parseMsvcListing)(text) : (0, asmListing_1.parseGnuAsm)(text),
            family: command.family,
            isSource: (file) => (0, compileCommand_1.samePath)((0, compileCommand_1.resolveListingPath)(file, entry.directory, distro), sourcePath),
            demangle: demangler(command.command, distro, msvc && path.dirname(msvc.compilerPath), makeTempDir),
            presetName: preset.displayName,
        };
    }
    finally {
        await fs.rm(dir, { recursive: true, force: true });
    }
}
async function functionSymbols(uri) {
    const found = (await vscode.commands.executeCommand('vscode.executeDocumentSymbolProvider', uri)) ?? [];
    const functionKinds = [
        vscode.SymbolKind.Function,
        vscode.SymbolKind.Method,
        vscode.SymbolKind.Constructor,
        vscode.SymbolKind.Operator,
    ];
    const flatten = (symbols) => symbols.flatMap((s) => [
        {
            name: s.name,
            start: s.range.start.line + 1,
            end: s.range.end.line + 1,
            isFunction: functionKinds.includes(s.kind),
        },
        ...flatten(s.children ?? []),
    ]);
    return flatten(found);
}
/** Renders the session's last compile; cheap enough to repeat when a display setting changes. */
async function render(session) {
    const compiled = session.compiled;
    if (!compiled) {
        return;
    }
    const sequence = ++session.renders;
    let range;
    if (session.target) {
        const symbol = (0, asmListing_1.functionNamed)(await functionSymbols(session.source), session.target.name, session.target.line);
        if (symbol) {
            // A selection moves with its function.
            const moved = symbol.start - session.target.line;
            if (session.selection && moved !== 0) {
                session.selection = { start: session.selection.start + moved, end: session.selection.end + moved };
            }
            session.target.line = symbol.start;
            range = symbol;
        }
    }
    const raw = vscode.workspace.getConfiguration('null-cpp').get('assembly.raw', false);
    const view = (0, asmListing_1.selectAsm)(compiled.listing, { isSource: compiled.isSource, range, selection: session.selection, raw });
    if (!raw) {
        view.lines = (0, asmListing_1.applyDemangled)(view.lines, await compiled.demangle((0, asmListing_1.mangledSymbols)(view.lines)));
    }
    if (sequence !== session.renders) {
        return;
    }
    const comment = compiled.family === 'msvc' ? ';' : '#';
    const level = session.opt === 'preset' ? 'preset flags' : `-${session.opt}`;
    const shown = raw
        ? 'raw output'
        : session.selection
            ? `lines ${session.selection.start}-${session.selection.end}`
            : range && session.target
                ? session.target.name
                : 'whole file';
    const header = `${comment} ${path.basename(session.source.fsPath)} · ${shown} · ${compiled.presetName} · ${level}`;
    const body = view.lines.length > 0 ? view.lines : [`${comment} No code was generated for this: it may be inlined, unused or a template without instances.`];
    session.scrollToTop = header !== session.view.lines[0];
    session.view = { lines: [header, ...body], sourceLines: [undefined, ...view.sourceLines] };
    session.text = session.view.lines.join('\n');
    changed.fire(session.uri);
}
async function refresh(context, session) {
    const generation = ++session.generation;
    await vscode.window.withProgress({ location: vscode.ProgressLocation.Window, title: `Compiling assembly for ${path.basename(session.source.fsPath)}` }, async () => {
        let result;
        try {
            result = await compile(context, session);
        }
        catch (error) {
            result = error instanceof Error ? error.message : String(error);
        }
        if (generation !== session.generation) {
            return;
        }
        if (typeof result === 'string') {
            session.compiled = undefined;
            showMessage(session, result);
            void vscode.window.showWarningMessage(result.split('\n')[0]);
            return;
        }
        session.compiled = result;
        try {
            await render(session);
        }
        catch (error) {
            showMessage(session, error instanceof Error ? error.message : String(error));
        }
    });
}
async function showAssembly(context) {
    const editor = vscode.window.activeTextEditor;
    if (!editor || !(0, cppLanguage_1.isCppDocument)(editor.document) || editor.document.uri.scheme !== 'file') {
        void vscode.window.showInformationMessage('Open a C/C++ source file to show its assembly.');
        return;
    }
    const { document, selection } = editor;
    if (document.isDirty) {
        await document.save();
    }
    const uri = vscode.Uri.from({ scheme: SCHEME, path: `${document.uri.path}.nullasm` });
    let session = sessions.get(uri.toString());
    if (!session) {
        session = { uri, source: document.uri, opt: 'preset', view: { lines: [], sourceLines: [] }, text: '; Compiling…', generation: 0, renders: 0 };
        sessions.set(uri.toString(), session);
    }
    const symbol = (0, asmListing_1.functionAt)(await functionSymbols(document.uri), selection.active.line + 1);
    session.target = symbol && { name: symbol.name, line: symbol.start };
    // A selection that ends at the start of a line does not include that line.
    const last = selection.end.character === 0 && selection.end.line > selection.start.line ? selection.end.line : selection.end.line + 1;
    session.selection = selection.isEmpty ? undefined : { start: selection.start.line + 1, end: last };
    const asm = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(asm, { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true, preview: false });
    await refresh(context, session);
}
const OPT_LEVELS = [
    { label: 'Preset flags', opt: 'preset' },
    { label: '-O0', opt: 'O0' },
    { label: '-O1', opt: 'O1' },
    { label: '-O2', opt: 'O2' },
    { label: '-O3', opt: 'O3' },
];
async function selectOptimization(context, uri) {
    // The title-bar button passes its view; the command palette passes nothing.
    const active = (uri ?? vscode.window.activeTextEditor?.document.uri)?.toString();
    const session = active === undefined ? undefined : sessions.get(active);
    if (!session) {
        return;
    }
    const picked = await vscode.window.showQuickPick(OPT_LEVELS.map((level) => ({ ...level, description: level.opt === session.opt ? 'current' : undefined })), { placeHolder: 'Optimisation level for this assembly view' });
    if (picked) {
        session.opt = picked.opt;
        await refresh(context, session);
    }
}
const editorsFor = (uri) => vscode.window.visibleTextEditors.filter((e) => e.document.uri.toString() === uri.toString());
function mark(editor, lines, reveal) {
    const ranges = lines.filter((l) => l < editor.document.lineCount).map((l) => new vscode.Range(l, 0, l, 0));
    editor.setDecorations(highlight, ranges);
    if (reveal && ranges.length > 0) {
        editor.revealRange(ranges[0], vscode.TextEditorRevealType.InCenterIfOutsideViewport);
    }
}
/** Highlights a source line and its instructions in both panes, scrolling the pane not clicked in. */
function link(session, sourceLine, from) {
    const asmLines = session.view.sourceLines.flatMap((l, i) => (l !== undefined && l === sourceLine ? [i] : []));
    for (const editor of editorsFor(session.uri)) {
        mark(editor, asmLines, from === 'source');
    }
    for (const editor of editorsFor(session.source)) {
        mark(editor, sourceLine === undefined || asmLines.length === 0 ? [] : [sourceLine - 1], from === 'asm');
    }
}
function registerAssemblyView(context) {
    output = vscode.window.createOutputChannel('Null C++ Assembly');
    highlight = vscode.window.createTextEditorDecorationType({
        isWholeLine: true,
        backgroundColor: new vscode.ThemeColor('editor.findMatchHighlightBackground'),
    });
    context.subscriptions.push(output, highlight, changed, vscode.workspace.registerTextDocumentContentProvider(SCHEME, {
        onDidChange: changed.event,
        provideTextDocumentContent: (uri) => sessions.get(uri.toString())?.text ?? '; Run "Null C++: Show Assembly" again.',
    }), vscode.commands.registerCommand('null-cpp.showAssembly', () => showAssembly(context)), vscode.commands.registerCommand('null-cpp.assembly.selectOptimization', (uri) => selectOptimization(context, uri)), vscode.window.onDidChangeTextEditorSelection(({ textEditor, selections }) => {
        const uri = textEditor.document.uri.toString();
        const line = selections[0].active.line;
        const asm = sessions.get(uri);
        if (asm) {
            link(asm, asm.view.sourceLines[line], 'asm');
            return;
        }
        for (const session of sessions.values()) {
            if (session.source.toString() === uri) {
                link(session, line + 1, 'source');
            }
        }
    }), vscode.workspace.onDidChangeTextDocument(({ document }) => {
        const session = sessions.get(document.uri.toString());
        if (!session) {
            return;
        }
        // Highlights refer to the previous listing's line numbers.
        for (const editor of [...editorsFor(session.uri), ...editorsFor(session.source)]) {
            editor.setDecorations(highlight, []);
        }
        if (session.scrollToTop) {
            session.scrollToTop = false;
            for (const editor of editorsFor(session.uri)) {
                editor.revealRange(new vscode.Range(0, 0, 0, 0), vscode.TextEditorRevealType.AtTop);
            }
        }
    }), vscode.workspace.onDidSaveTextDocument((document) => {
        const open = new Set(vscode.window.tabGroups.all.flatMap((g) => g.tabs.map((t) => (t.input instanceof vscode.TabInputText ? t.input.uri.toString() : ''))));
        for (const [key, session] of sessions) {
            // A closed view's document lingers for a while; do not keep compiling for it.
            if (session.source.toString() === document.uri.toString() && open.has(key)) {
                void refresh(context, session);
            }
        }
    }), vscode.workspace.onDidCloseTextDocument((document) => {
        const session = sessions.get(document.uri.toString());
        if (session) {
            sessions.delete(document.uri.toString());
            for (const editor of editorsFor(session.source)) {
                editor.setDecorations(highlight, []);
            }
        }
    }), vscode.workspace.onDidChangeConfiguration((event) => {
        if (event.affectsConfiguration('null-cpp.assembly.raw')) {
            for (const session of sessions.values()) {
                void render(session);
            }
        }
    }));
}
//# sourceMappingURL=assemblyView.js.map