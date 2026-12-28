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
exports.followCommands = followCommands;
exports.readSavedOutput = readSavedOutput;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const transcriptReader_1 = require("../claudeContext/transcriptReader");
const commandLog_1 = require("./commandLog");
const FIRST_WINDOW = 1024 * 1024;
const MAX_WINDOW = 16 * 1024 * 1024;
const MAX_SAVED = 20 * 1024 * 1024;
function read(file, start, end, midFile, previous) {
    const buf = (0, transcriptReader_1.readRange)(file, start, end);
    const { records, consumedBytes } = (0, transcriptReader_1.linesOf)(buf, midFile);
    // Complete lines, not one of them JSON: not a format we know. (The cut-off first line
    // of a window that starts mid-file is not counted.)
    const from = midFile ? buf.indexOf(0x0a) + 1 : 0;
    // Only on first sight: later, a single truncated line is just skipped.
    const junk = !previous && !records.length && buf.subarray(from, consumedBytes).toString('utf8').trim() !== '';
    const log = junk ? commandLog_1.UNAVAILABLE : (0, commandLog_1.readCommands)(records, previous ?? (0, commandLog_1.emptyLog)());
    return { offset: start + consumedBytes, log };
}
function followCommands(file, previous) {
    try {
        const size = fs.statSync(file).size;
        if (previous && previous.file === file && size >= previous.offset) {
            if (size === previous.offset)
                return previous;
            return { file, ...read(file, previous.offset, size, false, previous.log) };
        }
        for (let win = FIRST_WINDOW;; win *= 2) {
            const start = Math.max(0, size - win);
            const found = read(file, start, size, start > 0);
            if (start === 0 || win >= MAX_WINDOW || !found.log.available || found.log.commands.length >= commandLog_1.MAX_COMMANDS) {
                return { file, ...found };
            }
        }
    }
    catch {
        return previous?.file === file ? previous : { file, offset: 0, log: (0, commandLog_1.emptyLog)() };
    }
}
// The path comes from the transcript, so it must stay inside the folder of the transcripts.
function readSavedOutput(saved, projectDir) {
    try {
        // Checked as text first, so a path elsewhere (a network share) is never even touched.
        if (!path.resolve(saved).startsWith(path.resolve(projectDir) + path.sep))
            return undefined;
        const real = fs.realpathSync(saved);
        const rel = path.relative(fs.realpathSync(projectDir), real);
        if (!rel || rel.startsWith('..') || path.isAbsolute(rel))
            return undefined;
        const st = fs.statSync(real);
        if (!st.isFile() || st.size > MAX_SAVED)
            return undefined;
        return fs.readFileSync(real, 'utf8');
    }
    catch {
        return undefined;
    }
}
//# sourceMappingURL=commandReader.js.map