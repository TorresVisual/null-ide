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
  /** The file the function is defined in, and where the listing says so, its line. */
  home?: { file: string; line?: number };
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

/** The assembler escapes non-ASCII path bytes as `\\303\\274`. */
function unescapePath(quoted: string): string {
  const bytes = quoted.replace(/\\([0-7]{1,3}|.)/g, (_, escaped: string) =>
    /^[0-7]/.test(escaped) ? String.fromCharCode(parseInt(escaped, 8)) : escaped
  );
  // Only an escaped path holds single bytes to reassemble; any other is already text.
  return /\\[0-7]/.test(quoted) ? Buffer.from(bytes, 'latin1').toString('utf8') : bytes;
}

/** A listing as text: `cl` writes paths in the ANSI code page, the others UTF-8. */
export function decodeListing(bytes: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return bytes.toString('latin1');
  }
}

export function parseGnuAsm(text: string): Listing {
  const files = new Map<string, string>();
  const lines: AsmLine[] = [];
  const functions: AsmFunction[] = [];
  // CodeView numbers each inlined call; the rest are the functions themselves.
  const inlined = new Set<string>();
  let open: number | undefined;
  let home: AsmFunction['home'];
  let source: SourceLocation | undefined;

  const close = () => {
    if (open !== undefined) {
      functions.push({ start: open, end: lines.length, home });
      open = undefined;
    }
    home = undefined;
    source = undefined;
  };

  for (const line of splitLines(text)) {
    const trimmed = line.trim();
    // `.file 1 "name"`, `.file 0 "dir" "name"`, `.cv_file 1 "name" "checksum" 1`
    const file = /^\.(cv_)?file\s+(\d+)\s+"((?:[^"\\]|\\.)*)"(?:\s+"((?:[^"\\]|\\.)*)")?/.exec(trimmed);
    // `.loc file line col`, `.cv_loc function file line col`
    const loc = /^\.(?:loc|cv_loc\s+(\d+))\s+(\d+)\s+(\d+)/.exec(trimmed);
    const inlineSite = /^\.cv_inline_site_id\s+(\d+)/.exec(trimmed);
    if (inlineSite) {
      inlined.add(inlineSite[1]);
    }
    if (file) {
      const [, codeview, number, first, second] = file;
      let name = unescapePath(first);
      // DWARF 5 gives directory and name; CodeView's second string is a checksum.
      if (!codeview && second !== undefined) {
        const base = unescapePath(second);
        name = /^([a-z]:|[\\/])/i.test(base) ? base : `${name}/${base}`;
      }
      files.set(number, name);
    } else if (loc) {
      const [, site, fileNumber, lineNumber] = loc;
      const name = files.get(fileNumber);
      const number = Number(lineNumber);
      source = name !== undefined && number > 0 ? { file: name, line: number } : undefined;
      // The first location that is not inlined code is where the function is declared.
      if (!home && source && !(site !== undefined && inlined.has(site))) {
        home = source;
      }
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
  let home: AsmFunction['home'];
  let file: string | undefined;
  let source: SourceLocation | undefined;

  for (const line of splitLines(text)) {
    const trimmed = line.trim();
    const fileMarker = /^; File (.+)$/.exec(trimmed);
    // `/FA` writes "; Line 12", `/FAs` writes "; 12   : source text".
    const lineMarker = /^; (?:Line (\d+)$|(\d+)\s+:)/.exec(trimmed);
    if (fileMarker) {
      file = fileMarker[1];
      // The first marker after `PROC` names the function's own file.
      home ??= { file };
    } else if (lineMarker) {
      source = file === undefined ? undefined : { file, line: Number(lineMarker[1] ?? lineMarker[2]) };
    } else if (/\sPROC\b/.test(line) && !/^(EXTRN|PUBLIC)/.test(line)) {
      open = lines.length;
      home = undefined;
      source = undefined;
    }
    const instruction = /^\s/.test(line) && trimmed !== '' && !trimmed.startsWith(';');
    lines.push({ text: line, source: instruction && open !== undefined ? source : undefined });
    if (/\sENDP\b/.test(line) && open !== undefined) {
      functions.push({ start: open, end: lines.length, home: home ?? (file === undefined ? undefined : { file }) });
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
 * A function is the chosen one if its declaration lies in the range. MSVC listings do not name that
 * line, so there it is the last line taken from its own file: inlined code can come before it.
 */
function belongsTo(listing: Listing, fn: AsmFunction, options: SelectOptions): boolean {
  const body = listing.lines.slice(fn.start, fn.end);
  const { home } = fn;
  if (!home || !options.isSource(home.file)) {
    return false;
  }
  if (!options.range) {
    return true;
  }
  const line = home.line ?? Math.max(...body.filter((l) => l.source?.file === home.file).map((l) => l.source!.line));
  return line >= options.range.start && line <= options.range.end;
}

/** Labelled data blocks (jump tables, constants), by label. */
function dataBlocks(lines: AsmLine[]): Map<string, { label: number; data: number[] }> {
  const blocks = new Map<string, { label: number; data: number[] }>();
  lines.forEach((line, i) => {
    const label = LOCAL_LABEL.exec(line.text)?.[1] ?? GNU_LABEL.exec(line.text)?.[1];
    if (label === undefined) {
      return;
    }
    const data: number[] = [];
    for (let j = i + 1; j < lines.length; j++) {
      const trimmed = lines[j].text.trim();
      if (DATA.test(trimmed)) {
        data.push(j);
      } else if (!/^\.(p2)?align\b/.test(trimmed)) {
        break;
      }
    }
    if (data.length > 0) {
      blocks.set(label, { label: i, data });
    }
  });
  return blocks;
}

const tokens = (text: string): string[] => text.split(';')[0].match(/[\w.$@?]+/g) ?? [];

export function selectAsm(listing: Listing, options: SelectOptions): AsmView {
  const sourceLine = (line: AsmLine) => (line.source && options.isSource(line.source.file) ? line.source.line : undefined);
  if (options.raw) {
    return { lines: listing.lines.map((l) => l.text), sourceLines: listing.lines.map(sourceLine) };
  }

  const view: AsmView = { lines: [], sourceLines: [] };
  const { selection } = options;
  // A selection can reach beyond the function under the cursor.
  const range = selection ? undefined : options.range;
  const blocks = dataBlocks(listing.lines);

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
    const used = new Set(code.flatMap((l) => tokens(l.text)));
    // Data outside the function that it refers to; a table there can name further labels.
    const outside: Array<{ label: number; data: number[] }> = [];
    for (const name of used) {
      const block = blocks.get(name);
      if (block && (block.label < fn.start || block.label >= fn.end)) {
        outside.push(block);
        block.data.flatMap((i) => tokens(listing.lines[i].text)).forEach((token) => used.add(token));
      }
    }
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
    for (const i of outside.flatMap((block) => [block.label, ...block.data])) {
      view.lines.push(listing.lines[i].text);
      view.sourceLines.push(undefined);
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
      const symbol = match[1] ?? match[2];
      // String literals demangle to the placeholder `string', which says less than the symbol.
      if (!symbol.startsWith('??_C@')) {
        found.add(symbol);
      }
    }
  }
  return [...found];
}

export function applyDemangled(lines: string[], names: Map<string, string>): string[] {
  return lines.map((line) =>
    line.replace(MANGLED, (match, quoted: string | undefined, bare: string | undefined) => names.get(quoted ?? bare!) ?? match)
  );
}

/** Splits `symbols` so that each batch stays under `maxChars` on a command line. */
export function batches(symbols: string[], maxChars: number): string[][] {
  const result: string[][] = [];
  let length = maxChars;
  for (const symbol of symbols) {
    if (length + symbol.length + 1 > maxChars) {
      result.push([]);
      length = 0;
    }
    result[result.length - 1].push(symbol);
    length += symbol.length + 1;
  }
  return result;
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
