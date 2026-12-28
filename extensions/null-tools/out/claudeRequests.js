'use strict';
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.processClaudeRequests = processClaudeRequests;
exports.windowFolder = windowFolder;
// Requests from a local tool to open a prefilled Claude tab (#224). Every window reads the same
// directory, so a request is claimed before it is acted on.
const node_fs_1 = require("node:fs");
const node_path_1 = __importDefault(require("node:path"));
const MAX_AGE_MS = 60_000;
const MAX_PROMPT_LENGTH = 200;
// Control characters, the two Unicode line separators, and invisible or text-reversing characters.
const UNSAFE_PROMPT = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\p{Cf}]/u;
async function processClaudeRequests(dir, host) {
    let names;
    try {
        names = await node_fs_1.promises.readdir(dir);
    }
    catch {
        return;
    }
    for (const name of names) {
        const file = node_path_1.default.join(dir, name);
        // One locked or odd file must not stop the others.
        try {
            if (name.endsWith('.claim')) {
                if (await isOld(file, host.now()))
                    await node_fs_1.promises.rm(file, { force: true });
            }
            else if (name.endsWith('.json')) {
                await processRequest(file, host);
            }
        }
        catch (error) {
            console.error('claude requests:', file, error);
        }
    }
}
async function processRequest(file, host) {
    let text;
    try {
        text = await node_fs_1.promises.readFile(file, 'utf8');
    }
    catch {
        return;
    }
    const request = parse(text);
    if (!request) {
        // The tool may still be writing it.
        if (await isOld(file, host.now()))
            await node_fs_1.promises.rm(file, { force: true });
        return;
    }
    const expired = Math.abs(host.now() - request.created) > MAX_AGE_MS;
    if (expired || request.prompt.length > MAX_PROMPT_LENGTH || UNSAFE_PROMPT.test(request.prompt)) {
        await node_fs_1.promises.rm(file, { force: true });
        return;
    }
    if (!host.folder || folderKey(request.folder) !== folderKey(host.folder))
        return;
    if (!await claim(file))
        return;
    try {
        await host.open(request.prompt);
    }
    catch (error) {
        host.showError(`Could not open the requested Claude tab: ${error instanceof Error ? error.message : String(error)}`);
    }
}
function parse(text) {
    try {
        const value = JSON.parse(text);
        if (typeof value?.folder !== 'string' || !node_path_1.default.isAbsolute(value.folder))
            return undefined;
        if (typeof value.prompt !== 'string' || typeof value.created !== 'number')
            return undefined;
        return value;
    }
    catch {
        return undefined;
    }
}
function folderKey(folder) {
    const resolved = node_path_1.default.resolve(folder);
    return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}
// Two processes can both succeed in deleting one file on Windows, so the delete happens under an
// exclusively created marker, and only the window that finds the file still there has claimed it.
async function claim(file) {
    const marker = `${file}.claim`;
    try {
        await node_fs_1.promises.writeFile(marker, '', { flag: 'wx' });
    }
    catch {
        return false;
    }
    try {
        await node_fs_1.promises.unlink(file);
        return true;
    }
    catch {
        return false;
    }
    finally {
        // A marker left behind is swept once old; failing here would lose the claimed request.
        await node_fs_1.promises.rm(marker, { force: true }).catch(() => { });
    }
}
async function isOld(file, now) {
    try {
        return now - (await node_fs_1.promises.stat(file)).mtimeMs > MAX_AGE_MS;
    }
    catch {
        return false;
    }
}
/** The folder `Null.exe <folder>` would bring this window forward for, if there is one. */
function windowFolder(workspaceFile, folders) {
    if (workspaceFile || folders?.length !== 1 || folders[0].uri.scheme !== 'file')
        return undefined;
    return folders[0].uri.fsPath;
}
//# sourceMappingURL=claudeRequests.js.map