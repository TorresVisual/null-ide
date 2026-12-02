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
exports.readablePath = readablePath;
exports.writablePath = writablePath;
// Which files a note's editor may reach (no vscode import). Every path from the webview, or
// from note text, goes through here, and the caller uses the returned path, never its own
// input. Callers pass the document's own path as `notePath`, not one the webview sent, and
// serve `file` documents only.
// ponytail: checked, then used, so a link swapped in between the two is not seen, and a hard
// link counts as the file it sits at. Both need something already writing to the disk.
const fs_1 = require("fs");
const path = __importStar(require("path"));
// The folders beside a note, named after it, that the editor writes into.
const SIDECARS = ['assets', 'ink', 'pdf', 'diagrams'];
// Links followed on the way to one file before giving up, which also ends a loop of them.
const MAX_LINKS = 32;
// Windows ignores letter case. Only A to Z are folded: JavaScript also folds characters that
// NTFS keeps apart, such as the Kelvin sign into "k".
const fold = process.platform === 'win32'
    ? (p) => p.replace(/[A-Z]+/g, letters => letters.toLowerCase())
    : (p) => p;
/** Whether `child` is strictly below `parent`, comparing the paths exactly. */
function isBelow(parent, child) {
    const prefix = parent.endsWith(path.sep) ? parent : parent + path.sep;
    return child.length > prefix.length && child.startsWith(prefix);
}
/** The same ignoring case, for before the file system is asked. Real paths are compared exactly. */
const looksBelow = (parent, child) => isBelow(fold(path.resolve(parent)), fold(child));
/**
 * Throws if a link between `from` and `target` names a network share outside `from`: resolving
 * it would contact that server. So each link is read first, from the top down.
 * Returns where `target` is once the links are followed.
 */
async function refuseShareLinks(from, target, links = { left: MAX_LINKS }) {
    let at = from;
    for (const name of path.relative(from, target).split(path.sep)) {
        at = path.join(at, name);
        const link = await fs_1.promises.readlink(at).catch(() => undefined);
        if (link === undefined)
            continue;
        const next = path.resolve(path.dirname(at), link);
        if (links.left-- === 0 || (next.startsWith('\\\\') && !looksBelow(from, next)))
            throw new Error(`Refused link: ${at}`);
        // A relative link further down starts from where this one leads.
        at = await refuseShareLinks(path.parse(next).root, next, links);
    }
    return at;
}
/** `target` with every link resolved. Its end may not exist yet. */
async function realTarget(target) {
    try {
        return await fs_1.promises.realpath(target);
    }
    catch (error) {
        if (error.code !== 'ENOENT')
            throw error;
        const parent = path.dirname(target);
        // A drive that is gone has no parent left to try. Something that exists but resolves
        // to nothing is a broken link, which a write follows.
        if (parent === target || await fs_1.promises.lstat(target).then(() => true, () => false))
            throw error;
        return path.join(await realTarget(parent), path.basename(target));
    }
}
/**
 * Where reading `candidate` (relative to the note, or absolute) really leads, if that is
 * inside `root`: the note's workspace folder, or its own folder when it has none.
 */
async function readablePath(candidate, notePath, root) {
    const target = path.resolve(path.dirname(notePath), candidate);
    // Checked as text first: resolving a network path would already contact its server.
    if (!candidate || !looksBelow(root, target))
        return undefined;
    try {
        await refuseShareLinks(root, target);
        const real = await realTarget(target);
        return isBelow(await fs_1.promises.realpath(root), real) ? real : undefined;
    }
    catch {
        return undefined;
    }
}
/** Where writing `candidate` really leads, if that is the note or inside one of its sidecar folders. */
async function writablePath(candidate, notePath) {
    // Windows separators are never in a name we write: on Linux they would make a stray file, and
    // the same note opened on Windows would read them as a way out.
    if (candidate.includes('\\') && path.sep === '/')
        return undefined;
    const folder = path.dirname(notePath);
    const stem = path.parse(notePath).name;
    const target = path.resolve(folder, candidate);
    const sidecar = SIDECARS.map(suffix => path.join(folder, `${stem}.${suffix}`)).find(dir => looksBelow(dir, target));
    if (!candidate || (!sidecar && fold(target) !== fold(path.resolve(notePath))))
        return undefined;
    try {
        await refuseShareLinks(folder, target);
        const real = await realTarget(target);
        if (!sidecar)
            return real === await realTarget(notePath) ? real : undefined;
        // A sidecar folder that is a link leads somewhere else, even within the workspace.
        if (await fs_1.promises.lstat(sidecar).then(stats => stats.isSymbolicLink(), () => false))
            return undefined;
        return isBelow(await realTarget(sidecar), real) ? real : undefined;
    }
    catch {
        return undefined;
    }
}
//# sourceMappingURL=paths.js.map