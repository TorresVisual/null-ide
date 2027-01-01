import * as vscode from 'vscode';
import * as path from 'node:path';
import * as os from 'node:os';
import * as fs from 'node:fs/promises';
import { execFile } from 'node:child_process';
import {
  parseGnuAsm,
  parseMsvcListing,
  selectAsm,
  mangledSymbols,
  applyDemangled,
  batches,
  decodeListing,
  functionAt,
  functionNamed,
  type AsmView,
  type FunctionSymbol,
  type Listing,
  type Range,
} from './asmListing';
import {
  buildAsmCommand,
  findCompileEntry,
  resolveListingPath,
  wslExec,
  samePath,
  type CompileEntry,
  type CompilerFamily,
  type OptLevel,
} from './compileCommand';
import { activeBuild } from './cmakeToolbar';
import { isCppDocument } from './cppLanguage';
import { isHeaderFile } from './singleFileCompileArgs';
import * as toolchainRegistry from './toolchainRegistry';
import { toWslPath } from './wslPath';

const SCHEME = 'null-asm';

interface Compiled {
  listing: Listing;
  family: CompilerFamily;
  isSource(file: string): boolean;
  demangle(symbols: string[]): Promise<Map<string, string>>;
  presetName: string;
}

interface Session {
  uri: vscode.Uri;
  source: vscode.Uri;
  opt: OptLevel;
  /** The function shown, and the line it started on when last found. */
  target?: { name: string; line: number };
  selection?: Range;
  compiled?: Compiled;
  view: AsmView;
  text: string;
  /** Set when the view now shows something else, so the old scroll position means nothing. */
  scrollToTop?: boolean;
  /** Discards the result of a compile that a newer one has overtaken. */
  generation: number;
  /** The same for renders, which a setting can restart without a compile. */
  renders: number;
}

const sessions = new Map<string, Session>();
const changed = new vscode.EventEmitter<vscode.Uri>();
let output: vscode.OutputChannel;
let highlight: vscode.TextEditorDecorationType;

function showMessage(session: Session, message: string): void {
  session.view = { lines: message.split('\n').map((l) => `; ${l}`), sourceLines: [] };
  session.text = session.view.lines.join('\n');
  changed.fire(session.uri);
}

function exec(command: string, args: string[], options: { cwd?: string; env?: NodeJS.ProcessEnv }): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    execFile(command, args, { ...options, timeout: 120_000, maxBuffer: 64 * 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ ok: !error, output: `${stdout}${stderr}${error && !stderr && !stdout ? error.message : ''}` });
    });
  });
}

/** Runs the compiler's demangler over `symbols`; those it cannot decode stay as they are. */
function demangler(compiler: string, distro: string | undefined, msvcBin: string | undefined, tempDir: () => Promise<string>) {
  return async (symbols: string[]): Promise<Map<string, string>> => {
    const names = new Map<string, string>();
    const add = (batch: string[], text: string) => {
      const decoded = text.trimEnd().split(/\r?\n/);
      if (decoded.length === batch.length) {
        batch.forEach((symbol, i) => names.set(symbol, decoded[i]));
      }
    };

    const itanium = symbols.filter((s) => s.startsWith('_Z'));
    const beside = path.join(path.dirname(compiler), 'llvm-cxxfilt.exe');
    const candidates = distro ? ['c++filt'] : [beside, 'llvm-cxxfilt', 'c++filt'];
    for (const batch of batches(itanium, 8000)) {
      for (const candidate of candidates) {
        const run = distro ? wslExec(candidate, batch, distro) : { command: candidate, args: batch };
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
      } finally {
        await fs.rm(dir, { recursive: true, force: true });
      }
    }
    return names;
  };
}

const makeTempDir = () => fs.mkdtemp(path.join(os.tmpdir(), 'null-asm-'));

/** Compiles the session's source with the active preset's command, or says why it cannot. */
async function compile(context: vscode.ExtensionContext, session: Session): Promise<Compiled | string> {
  const build = activeBuild(context);
  if (!build) {
    return 'No CMake preset is selected. Select and configure one, then save the source file.';
  }
  const { preset, toolchain: presetToolchain } = build;
  const toolchains = toolchainRegistry.list();
  const distro = preset.isWsl && process.platform === 'win32' ? presetToolchain?.wslDistro : undefined;
  if (preset.isWsl && process.platform === 'win32' && !distro) {
    return `No WSL toolchain detected for preset "${preset.displayName}".`;
  }

  let entries: CompileEntry[];
  const database = path.join(preset.binaryDir, 'compile_commands.json');
  try {
    entries = JSON.parse(await fs.readFile(database, 'utf8')) as CompileEntry[];
  } catch {
    return (
      `No compile commands: ${database} is missing or unreadable.\n` +
      'Configure the preset with CMAKE_EXPORT_COMPILE_COMMANDS=ON. Visual Studio generators never write\n' +
      'this file: use a Ninja or Makefiles preset.'
    );
  }

  const sourcePath = session.source.fsPath;
  const entry = findCompileEntry(entries, sourcePath, distro);
  if (!entry) {
    return isHeaderFile(sourcePath)
      ? `${path.basename(sourcePath)} is a header: it has no compile command of its own.\nShow the assembly from a source file that includes it.`
      : `${path.basename(sourcePath)} has no compile command in preset "${preset.displayName}".\nAdd it to a target and configure again.`;
  }

  // cl, clang-cl and Windows clang all need the Visual Studio environment.
  const msvc = presetToolchain?.kind === 'msvc' ? presetToolchain : toolchains.find((t) => t.kind === 'msvc');
  const msvcEnv = !preset.isWsl && msvc ? await toolchainRegistry.getMsvcDevEnvironment(msvc) : undefined;

  const dir = await makeTempDir();
  try {
    const asmPath = path.join(dir, 'out.asm');
    const command = buildAsmCommand(entry, {
      asmPath: distro ? toWslPath(asmPath) : asmPath,
      objPath: path.join(dir, 'out.obj'),
      opt: session.opt,
      isWsl: preset.isWsl,
    });
    const run = distro
      ? wslExec(command.command, command.args, distro, entry.directory)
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
    const text = decodeListing(await fs.readFile(asmPath));
    return {
      listing: command.family === 'msvc' ? parseMsvcListing(text) : parseGnuAsm(text),
      family: command.family,
      isSource: (file) => samePath(resolveListingPath(file, entry.directory, distro), sourcePath),
      demangle: demangler(command.command, distro, msvc && path.dirname(msvc.compilerPath), makeTempDir),
      presetName: preset.displayName,
    };
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

async function functionSymbols(uri: vscode.Uri): Promise<FunctionSymbol[]> {
  const found =
    (await vscode.commands.executeCommand<vscode.DocumentSymbol[] | undefined>('vscode.executeDocumentSymbolProvider', uri)) ?? [];
  const functionKinds = [
    vscode.SymbolKind.Function,
    vscode.SymbolKind.Method,
    vscode.SymbolKind.Constructor,
    vscode.SymbolKind.Operator,
  ];
  const flatten = (symbols: vscode.DocumentSymbol[]): FunctionSymbol[] =>
    symbols.flatMap((s) => [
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
async function render(session: Session): Promise<void> {
  const compiled = session.compiled;
  if (!compiled) {
    return;
  }
  const sequence = ++session.renders;
  let range: Range | undefined;
  if (session.target) {
    const symbol = functionNamed(await functionSymbols(session.source), session.target.name, session.target.line);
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
  const raw = vscode.workspace.getConfiguration('null-cpp').get<boolean>('assembly.raw', false);
  const view = selectAsm(compiled.listing, { isSource: compiled.isSource, range, selection: session.selection, raw });
  if (!raw) {
    view.lines = applyDemangled(view.lines, await compiled.demangle(mangledSymbols(view.lines)));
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

async function refresh(context: vscode.ExtensionContext, session: Session): Promise<void> {
  const generation = ++session.generation;
  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Window, title: `Compiling assembly for ${path.basename(session.source.fsPath)}` },
    async () => {
      let result: Compiled | string;
      try {
        result = await compile(context, session);
      } catch (error) {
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
      } catch (error) {
        showMessage(session, error instanceof Error ? error.message : String(error));
      }
    }
  );
}

async function showAssembly(context: vscode.ExtensionContext): Promise<void> {
  const editor = vscode.window.activeTextEditor;
  if (!editor || !isCppDocument(editor.document) || editor.document.uri.scheme !== 'file') {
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

  const symbol = functionAt(await functionSymbols(document.uri), selection.active.line + 1);
  session.target = symbol && { name: symbol.name, line: symbol.start };
  // A selection that ends at the start of a line does not include that line.
  const last = selection.end.character === 0 && selection.end.line > selection.start.line ? selection.end.line : selection.end.line + 1;
  session.selection = selection.isEmpty ? undefined : { start: selection.start.line + 1, end: last };

  const asm = await vscode.workspace.openTextDocument(uri);
  await vscode.window.showTextDocument(asm, { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true, preview: false });
  await refresh(context, session);
}

const OPT_LEVELS: Array<{ label: string; opt: OptLevel }> = [
  { label: 'Preset flags', opt: 'preset' },
  { label: '-O0', opt: 'O0' },
  { label: '-O1', opt: 'O1' },
  { label: '-O2', opt: 'O2' },
  { label: '-O3', opt: 'O3' },
];

async function selectOptimization(context: vscode.ExtensionContext, uri?: vscode.Uri): Promise<void> {
  // The title-bar button passes its view; the command palette passes nothing.
  const active = (uri ?? vscode.window.activeTextEditor?.document.uri)?.toString();
  const session = active === undefined ? undefined : sessions.get(active);
  if (!session) {
    return;
  }
  const picked = await vscode.window.showQuickPick(
    OPT_LEVELS.map((level) => ({ ...level, description: level.opt === session.opt ? 'current' : undefined })),
    { placeHolder: 'Optimisation level for this assembly view' }
  );
  if (picked) {
    session.opt = picked.opt;
    await refresh(context, session);
  }
}

const editorsFor = (uri: vscode.Uri) => vscode.window.visibleTextEditors.filter((e) => e.document.uri.toString() === uri.toString());

function mark(editor: vscode.TextEditor, lines: number[], reveal: boolean): void {
  const ranges = lines.filter((l) => l < editor.document.lineCount).map((l) => new vscode.Range(l, 0, l, 0));
  editor.setDecorations(highlight, ranges);
  if (reveal && ranges.length > 0) {
    editor.revealRange(ranges[0], vscode.TextEditorRevealType.InCenterIfOutsideViewport);
  }
}

/** Highlights a source line and its instructions in both panes, scrolling the pane not clicked in. */
function link(session: Session, sourceLine: number | undefined, from: 'source' | 'asm'): void {
  const asmLines = session.view.sourceLines.flatMap((l, i) => (l !== undefined && l === sourceLine ? [i] : []));
  for (const editor of editorsFor(session.uri)) {
    mark(editor, asmLines, from === 'source');
  }
  for (const editor of editorsFor(session.source)) {
    mark(editor, sourceLine === undefined || asmLines.length === 0 ? [] : [sourceLine - 1], from === 'asm');
  }
}

export function registerAssemblyView(context: vscode.ExtensionContext): void {
  output = vscode.window.createOutputChannel('Null C++ Assembly');
  highlight = vscode.window.createTextEditorDecorationType({
    isWholeLine: true,
    backgroundColor: new vscode.ThemeColor('editor.findMatchHighlightBackground'),
  });

  context.subscriptions.push(
    output,
    highlight,
    changed,
    vscode.workspace.registerTextDocumentContentProvider(SCHEME, {
      onDidChange: changed.event,
      provideTextDocumentContent: (uri) => sessions.get(uri.toString())?.text ?? '; Run "Null C++: Show Assembly" again.',
    }),
    vscode.commands.registerCommand('null-cpp.showAssembly', () => showAssembly(context)),
    vscode.commands.registerCommand('null-cpp.assembly.selectOptimization', (uri?: vscode.Uri) => selectOptimization(context, uri)),
    vscode.window.onDidChangeTextEditorSelection(({ textEditor, selections }) => {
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
    }),
    vscode.workspace.onDidChangeTextDocument(({ document }) => {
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
    }),
    vscode.workspace.onDidSaveTextDocument((document) => {
      const open = new Set(
        vscode.window.tabGroups.all.flatMap((g) =>
          g.tabs.map((t) => (t.input instanceof vscode.TabInputText ? t.input.uri.toString() : ''))
        )
      );
      for (const [key, session] of sessions) {
        // A closed view's document lingers for a while; do not keep compiling for it.
        if (session.source.toString() === document.uri.toString() && open.has(key)) {
          void refresh(context, session);
        }
      }
    }),
    vscode.workspace.onDidCloseTextDocument((document) => {
      const session = sessions.get(document.uri.toString());
      if (session) {
        sessions.delete(document.uri.toString());
        for (const editor of editorsFor(session.source)) {
          editor.setDecorations(highlight, []);
        }
      }
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('null-cpp.assembly.raw')) {
        for (const session of sessions.values()) {
          void render(session);
        }
      }
    })
  );
}
