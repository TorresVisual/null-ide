/** Parses assembly listings (GNU-style `.s` and MSVC `.asm`) and picks what the assembly view shows. */

export interface Range {
  /** 1-based, inclusive. */
  start: number;
  end: number;
}

export interface SourceLocation {
  /** As the listing names it; may be relative to the compile directory. */
  file: string;
  line: number;
}

export interface AsmLine {
  text: string;
  source?: SourceLocation;
}

export interface AsmFunction {
  /** Index of the label (or `PROC`) line. */
  start: number;
  /** Index after the last line. */
  end: number;
}

export interface Listing {
  lines: AsmLine[];
  functions: AsmFunction[];
}

export interface AsmView {
  lines: string[];
  /** Per line: the line of the source file it came from. */
  sourceLines: Array<number | undefined>;
}

export interface SelectOptions {
  isSource(file: string): boolean;
  /** The function under the cursor. */
  range?: Range;
  /** Selected source lines; narrows the view to their instructions. */
  selection?: Range;
  raw?: boolean;
}

function splitLines(text: string): string[] {
  return text.trimEnd().split(/\r?\n/);
}

const GNU_LABEL = /^("[^"]+"|[A-Za-z_?$@][^\s:#"]*):/;
const GNU_FUNCTION_END = /^\.(LFE\d+|Lfunc_end\d+):/;

export function parseGnuAsm(text: string): Listing {
  const files = new Map<string, string>();
  const lines: AsmLine[] = [];
  const functions: AsmFunction[] = [];
  let open: number | undefined;
  let source: SourceLocation | undefined;

  const close = () => {
    if (open !== undefined) {
      functions.push({ start: open, end: lines.length });
      open = undefined;
    }
    source = undefined;
  };

  for (const line of splitLines(text)) {
    const trimmed = line.trim();
    // `.file 1 "name"`, `.file 0 "dir" "name"`, `.cv_file 1 "name" "checksum" 1`
    const file = /^\.(cv_)?file\s+(\d+)\s+"((?:[^"\\]|\\.)*)"(?:\s+"((?:[^"\\]|\\.)*)")?/.exec(trimmed);
    // `.loc file line col`, `.cv_loc function file line col`
    const loc = /^\.(?:loc|cv_loc\s+\d+)\s+(\d+)\s+(\d+)/.exec(trimmed);
    if (file) {
      const [, codeview, number, first, second] = file;
      const name = !codeview && second !== undefined ? second : first;
      files.set(number, name.replace(/\\(.)/g, '$1'));
    } else if (loc) {
      const name = files.get(loc[1]);
      const number = Number(loc[2]);
      source = name !== undefined && number > 0 ? { file: name, line: number } : undefined;
    } else if (GNU_LABEL.test(line)) {
      close();
      open = lines.length;
    }
    const instruction = trimmed !== '' && !/^[.#]/.test(trimmed) && !trimmed.endsWith(':') && !GNU_LABEL.test(line);
    lines.push({ text: line, source: instruction ? source : undefined });
    if (GNU_FUNCTION_END.test(line)) {
      close();
    }
  }
  close();
  return { lines, functions };
}

export function parseMsvcListing(text: string): Listing {
  const lines: AsmLine[] = [];
  const functions: AsmFunction[] = [];
  let open: number | undefined;
  let file: string | undefined;
  let source: SourceLocation | undefined;

  for (const line of splitLines(text)) {
    const trimmed = line.trim();
    const fileMarker = /^; File (.+)$/.exec(trimmed);
    // `/FA` writes "; Line 12", `/FAs` writes "; 12   : source text".
    const lineMarker = /^; (?:Line (\d+)$|(\d+)\s+:)/.exec(trimmed);
    if (fileMarker) {
      file = fileMarker[1];
    } else if (lineMarker) {
      source = file === undefined ? undefined : { file, line: Number(lineMarker[1] ?? lineMarker[2]) };
    } else if (/\sPROC\b/.test(line) && !/^(EXTRN|PUBLIC)/.test(line)) {
      open = lines.length;
      source = undefined;
    }
    const instruction = /^\s/.test(line) && trimmed !== '' && !trimmed.startsWith(';');
    lines.push({ text: line, source: instruction && open !== undefined ? source : undefined });
    if (/\sENDP\b/.test(line) && open !== undefined) {
      functions.push({ start: open, end: lines.length });
      open = undefined;
    }
  }
  return { lines, functions };
}

const DATA = /^(\.(ascii|asciz|string|byte|short|value|word|long|quad|zero)|D[BWDQ])\s/;
const LOCAL_LABEL = /^(\.L[\w.$@?]*|\$[\w$@?]+):/;

/** Instructions and data: what is neither a label, a directive nor a comment. */
function isCode(trimmed: string): boolean {
  if (DATA.test(trimmed)) {
    return true;
  }
  return trimmed !== '' && !/^[.;#]/.test(trimmed) && !LOCAL_LABEL.test(trimmed) && !/\sENDP\b/.test(trimmed);
}

/**
 * A function is the chosen one if the last line it takes from the source file lies in the range:
 * the first one can belong to another function whose body was inlined at the top.
 */
function belongsTo(listing: Listing, fn: AsmFunction, options: SelectOptions): boolean {
  const body = listing.lines.slice(fn.start, fn.end);
  // The first located line names the function's own file; later ones can be inlined headers.
  const home = body.find((l) => l.source)?.source?.file;
  if (home === undefined || !options.isSource(home)) {
    return false;
  }
  if (!options.range) {
    return true;
  }
  const last = Math.max(...body.filter((l) => l.source?.file === home).map((l) => l.source!.line));
  return last >= options.range.start && last <= options.range.end;
}

export function selectAsm(listing: Listing, options: SelectOptions): AsmView {
  const sourceLine = (line: AsmLine) => (line.source && options.isSource(line.source.file) ? line.source.line : undefined);
  if (options.raw) {
    return { lines: listing.lines.map((l) => l.text), sourceLines: listing.lines.map(sourceLine) };
  }

  const view: AsmView = { lines: [], sourceLines: [] };
  const { selection } = options;
  // A selection can reach beyond the function under the cursor.
  const range = selection ? undefined : options.range;

  for (const fn of listing.functions) {
    if (!belongsTo(listing, fn, { ...options, range })) {
      continue;
    }
    const [header, ...body] = listing.lines.slice(fn.start, fn.end);
    const wanted = (line: AsmLine) => {
      const number = sourceLine(line);
      return !selection || (number !== undefined && number >= selection.start && number <= selection.end);
    };
    const code = body.filter((l) => isCode(l.text.trim()) && (wanted(l) || (!selection && DATA.test(l.text.trim()))));
    if (code.length === 0) {
      continue;
    }
    const used = new Set(code.flatMap((l) => l.text.split(';')[0].match(/[\w.$@?]+/g) ?? []));
    const kept = new Set(code);

    if (view.lines.length > 0) {
      view.lines.push('');
      view.sourceLines.push(undefined);
    }
    view.lines.push(header.text);
    view.sourceLines.push(undefined);
    for (const line of body) {
      const label = LOCAL_LABEL.exec(line.text.trim())?.[1];
      if (kept.has(line) || (label !== undefined && used.has(label))) {
        view.lines.push(line.text);
        view.sourceLines.push(sourceLine(line));
      }
    }
  }
  return view;
}

// Itanium `_Z...`, and MSVC `?name@...`, which GNU-style listings put in quotes.
const MANGLED = /"(\?[^"\s]+)"|(?<![\w?$@])(_Z\w+|\?[\w?$@]*@[\w?$@]*)/g;

export function mangledSymbols(lines: string[]): string[] {
  const found = new Set<string>();
  for (const line of lines) {
    for (const match of line.matchAll(MANGLED)) {
      found.add(match[1] ?? match[2]);
    }
  }
  return [...found];
}

export function applyDemangled(lines: string[], names: Map<string, string>): string[] {
  return lines.map((line) =>
    line.replace(MANGLED, (match, quoted: string | undefined, bare: string | undefined) => names.get(quoted ?? bare!) ?? match)
  );
}

export interface FunctionSymbol extends Range {
  name: string;
  isFunction: boolean;
}

/** The innermost function containing `line`. */
export function functionAt(symbols: FunctionSymbol[], line: number): FunctionSymbol | undefined {
  return symbols
    .filter((s) => s.isFunction && s.start <= line && line <= s.end)
    .sort((a, b) => a.end - a.start - (b.end - b.start))[0];
}

/** The function of that name closest to where it was: edits above it move it. */
export function functionNamed(symbols: FunctionSymbol[], name: string, near: number): FunctionSymbol | undefined {
  return symbols
    .filter((s) => s.isFunction && s.name === name)
    .sort((a, b) => Math.abs(a.start - near) - Math.abs(b.start - near))[0];
}
