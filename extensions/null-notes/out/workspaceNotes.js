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
exports.listWorkspace = listWorkspace;
exports.openablePath = openablePath;
exports.readNote = readNote;
exports.codeStatuses = codeStatuses;
// The workspace as the editor needs it for links (no vscode import): the note list for
// `[[links]]` and `![[embeds]]`, an embedded note's text, and which code links point at a
// file. Every path goes through `readablePath`, with the document's own path.
const fs_1 = require("fs");
const path = __importStar(require("path"));
const paths_1 = require("./paths");
const SKIP = new Set(['node_modules']);
// ponytail: a plain walk capped at this many files; a huge repo gets a partial list.
// Upgrade to findFiles with a watcher-fed index if that bites.
const MAX_FILES = 20_000;
const NOTE_EXTENSIONS = new Set(['.md', '.base', '.canvas']);
async function listWorkspace(root) {
    const out = { notes: [], canvases: [] };
    let seen = 0;
    const walk = async (dir) => {
        for (const entry of await fs_1.promises.readdir(dir, { withFileTypes: true }).catch(() => [])) {
            if (++seen > MAX_FILES)
                return;
            if (entry.name.startsWith('.') || SKIP.has(entry.name))
                continue;
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                await walk(full);
                continue;
            }
            const ext = path.extname(entry.name).toLowerCase();
            if (ext === '.md') {
                const stat = await fs_1.promises.stat(full).catch(() => undefined);
                out.notes.push({ id: full, title: path.parse(entry.name).name, path: full, workspace: root, updatedAt: stat?.mtimeMs ?? 0 });
            }
            else if (ext === '.base' || ext === '.canvas') {
                out.canvases.push(full);
            }
        }
    };
    await walk(root);
    return out;
}
/** The real path of `target` if it may be opened, else undefined. A code target is relative to the workspace. */
async function openablePath(kind, target, notePath, root) {
    if (kind === 'note' && !NOTE_EXTENSIONS.has(path.extname(target).toLowerCase()))
        return undefined;
    const real = await (0, paths_1.readablePath)(path.resolve(kind === 'code' ? root : path.dirname(notePath), target), notePath, root);
    if (!real || !(await fs_1.promises.stat(real).then(s => s.isFile(), () => false)))
        return undefined;
    return real;
}
/** An embedded note's text, or throws. */
async function readNote(notePath, root, target) {
    const real = await openablePath('note', target, notePath, root);
    if (!real)
        throw new Error(`Not available: ${target}`);
    return fs_1.promises.readFile(real, 'utf8');
}
/** One status per target, in order. A stale line is not checked (code-link warnings are out of scope). */
function codeStatuses(root, notePath, targets) {
    return Promise.all(targets.map(async ({ target }) => ((await openablePath('code', target, notePath, root)) ? 'ok' : 'missing')));
}
//# sourceMappingURL=workspaceNotes.js.map