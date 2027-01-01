"use strict";
/** Parses assembly listings (GNU-style `.s` and MSVC `.asm`) and picks what the assembly view shows. */
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseGnuAsm = parseGnuAsm;
exports.parseMsvcListing = parseMsvcListing;
exports.selectAsm = selectAsm;
exports.mangledSymbols = mangledSymbols;
exports.applyDemangled = applyDemangled;
exports.functionAt = functionAt;
exports.functionNamed = functionNamed;
function splitLines(text) {
    return text.trimEnd().split(/\r?\n/);
}
const GNU_LABEL = /^("[^"]+"|[A-Za-z_?$@][^\s:#"]*):/;
const GNU_FUNCTION_END = /^\.(LFE\d+|Lfunc_end\d+):/;
function parseGnuAsm(text) {
    const files = new Map();
    const lines = [];
    const functions = [];
    let open;
    let source;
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
        }
        else if (loc) {
            const name = files.get(loc[1]);
            const number = Number(loc[2]);
            source = name !== undefined && number > 0 ? { file: name, line: number } : undefined;
        }
        else if (GNU_LABEL.test(line)) {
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
function parseMsvcListing(text) {
    const lines = [];
    const functions = [];
    let open;
    let file;
    let source;
    for (const line of splitLines(text)) {
        const trimmed = line.trim();
        const fileMarker = /^; File (.+)$/.exec(trimmed);
        // `/FA` writes "; Line 12", `/FAs` writes "; 12   : source text".
        const lineMarker = /^; (?:Line (\d+)$|(\d+)\s+:)/.exec(trimmed);
        if (fileMarker) {
            file = fileMarker[1];
        }
        else if (lineMarker) {
            source = file === undefined ? undefined : { file, line: Number(lineMarker[1] ?? lineMarker[2]) };
        }
        else if (/\sPROC\b/.test(line) && !/^(EXTRN|PUBLIC)/.test(line)) {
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
function isCode(trimmed) {
    if (DATA.test(trimmed)) {
        return true;
    }
    return trimmed !== '' && !/^[.;#]/.test(trimmed) && !LOCAL_LABEL.test(trimmed) && !/\sENDP\b/.test(trimmed);
}
/**
 * A function is the chosen one if the last line it takes from the source file lies in the range:
 * the first one can belong to another function whose body was inlined at the top.
 */
function belongsTo(listing, fn, options) {
    const body = listing.lines.slice(fn.start, fn.end);
    // The first located line names the function's own file; later ones can be inlined headers.
    const home = body.find((l) => l.source)?.source?.file;
    if (home === undefined || !options.isSource(home)) {
        return false;
    }
    if (!options.range) {
        return true;
    }
    const last = Math.max(...body.filter((l) => l.source?.file === home).map((l) => l.source.line));
    return last >= options.range.start && last <= options.range.end;
}
function selectAsm(listing, options) {
    const sourceLine = (line) => (line.source && options.isSource(line.source.file) ? line.source.line : undefined);
    if (options.raw) {
        return { lines: listing.lines.map((l) => l.text), sourceLines: listing.lines.map(sourceLine) };
    }
    const view = { lines: [], sourceLines: [] };
    const { selection } = options;
    // A selection can reach beyond the function under the cursor.
    const range = selection ? undefined : options.range;
    for (const fn of listing.functions) {
        if (!belongsTo(listing, fn, { ...options, range })) {
            continue;
        }
        const [header, ...body] = listing.lines.slice(fn.start, fn.end);
        const wanted = (line) => {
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
function mangledSymbols(lines) {
    const found = new Set();
    for (const line of lines) {
        for (const match of line.matchAll(MANGLED)) {
            found.add(match[1] ?? match[2]);
        }
    }
    return [...found];
}
function applyDemangled(lines, names) {
    return lines.map((line) => line.replace(MANGLED, (match, quoted, bare) => names.get(quoted ?? bare) ?? match));
}
/** The innermost function containing `line`. */
function functionAt(symbols, line) {
    return symbols
        .filter((s) => s.isFunction && s.start <= line && line <= s.end)
        .sort((a, b) => a.end - a.start - (b.end - b.start))[0];
}
/** The function of that name closest to where it was: edits above it move it. */
function functionNamed(symbols, name, near) {
    return symbols
        .filter((s) => s.isFunction && s.name === name)
        .sort((a, b) => Math.abs(a.start - near) - Math.abs(b.start - near))[0];
}
//# sourceMappingURL=asmListing.js.map