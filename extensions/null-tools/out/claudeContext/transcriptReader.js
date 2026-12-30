'use strict';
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
exports.readRange = readRange;
exports.linesOf = linesOf;
exports.issueOf = issueOf;
exports.listSessions = listSessions;
exports.advance = advance;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const followAlong_1 = require("../followAlong");
const claudeContext_1 = require("./claudeContext");
const TITLE_TAIL = 64 * 1024;
const FIRST_WINDOW = 256 * 1024;
const MAX_WINDOW = 8 * 1024 * 1024;
function readRange(file, start, end) {
    const fd = fs.openSync(file, 'r');
    try {
        const buf = Buffer.alloc(end - start);
        const n = fs.readSync(fd, buf, 0, buf.length, start);
        return buf.subarray(0, n);
    }
    finally {
        fs.closeSync(fd);
    }
}
// Complete lines of buf; when the read started mid-file the leading partial line is dropped.
function linesOf(buf, midFile) {
    let skip = 0;
    if (midFile) {
        const nl = buf.indexOf(0x0a);
        if (nl === -1)
            return { records: [], consumedBytes: 0 };
        skip = nl + 1;
    }
    const { lines, consumedLength } = (0, followAlong_1.parseAppendedLines)(buf.subarray(skip).toString('utf8'));
    const consumed = buf.subarray(skip).toString('utf8').slice(0, consumedLength);
    return { records: lines, consumedBytes: skip + Buffer.byteLength(consumed) };
}
function titleOf(file, size) {
    const start = Math.max(0, size - TITLE_TAIL);
    const tail = (0, claudeContext_1.latestTitle)(linesOf(readRange(file, start, size), start > 0).records);
    if (tail !== undefined || start === 0)
        return tail;
    // ponytail: title records can sit outside the last 64 KB of a long session; scan the whole
    // file once (only when the tail has none and the file is new to the cache).
    const records = [];
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
        if (!line.includes('-title"'))
            continue;
        try {
            records.push(JSON.parse(line));
        }
        catch { /* skip */ }
    }
    return (0, claudeContext_1.latestTitle)(records);
}
// Reads the whole transcript: only for a user action, never on refresh.
function issueOf(file) {
    const records = [];
    try {
        for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
            if (!line.includes('"type":"user"') || !line.includes('#'))
                continue;
            try {
                records.push(JSON.parse(line));
            }
            catch { /* skip */ }
        }
    }
    catch {
        return undefined;
    }
    return (0, claudeContext_1.latestIssue)(records);
}
function listSessions(projectDir, cache) {
    let entries;
    try {
        entries = fs.readdirSync(projectDir);
    }
    catch {
        return [];
    }
    const out = [];
    for (const name of entries) {
        if (!name.endsWith('.jsonl'))
            continue;
        const file = path.join(projectDir, name);
        try {
            const st = fs.statSync(file);
            if (!st.isFile())
                continue;
            const hit = cache.get(file);
            if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) {
                out.push(hit.info);
                continue;
            }
            const tailTitle = linesOf(readRange(file, Math.max(0, st.size - TITLE_TAIL), st.size), st.size > TITLE_TAIL).records;
            const title = (0, claudeContext_1.latestTitle)(tailTitle) ?? (hit ? hit.info.title : titleOf(file, st.size));
            const prompt = title === undefined ? (0, claudeContext_1.latestPrompt)(tailTitle) : undefined;
            const info = { sessionId: name.slice(0, -'.jsonl'.length), file, title, prompt, mtimeMs: st.mtimeMs };
            cache.set(file, { mtimeMs: st.mtimeMs, size: st.size, info });
            out.push(info);
        }
        catch {
            continue;
        }
    }
    return out;
}
function advance(file, prev) {
    let size;
    try {
        size = fs.statSync(file).size;
    }
    catch {
        return { file, offset: 0 };
    }
    try {
        if (prev && prev.file === file && size >= prev.offset) {
            if (size === prev.offset)
                return prev;
            const { records, consumedBytes } = linesOf(readRange(file, prev.offset, size), false);
            return {
                file,
                offset: prev.offset + consumedBytes,
                usage: (0, claudeContext_1.readUsage)(records, prev.usage),
                title: (0, claudeContext_1.latestTitle)(records, prev.title),
            };
        }
        // First sight (or the file shrank): read the tail, doubling until a reply is found.
        for (let win = FIRST_WINDOW;; win *= 2) {
            const start = Math.max(0, size - win);
            const { records, consumedBytes } = linesOf(readRange(file, start, size), start > 0);
            const usage = (0, claudeContext_1.readUsage)(records);
            if (usage || start === 0 || win >= MAX_WINDOW) {
                return { file, offset: start + consumedBytes, usage, title: (0, claudeContext_1.latestTitle)(records) ?? titleOf(file, size) };
            }
        }
    }
    catch {
        return { file, offset: prev?.file === file ? prev.offset : 0, usage: prev?.usage, title: prev?.title };
    }
}
//# sourceMappingURL=transcriptReader.js.map