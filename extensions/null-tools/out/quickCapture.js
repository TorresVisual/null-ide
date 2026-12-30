"use strict";
// Quick capture (#206): one typed line becomes an idea in the exec Hub's Notes page. No vscode import.
// The Hub server is plugin/hub/hub.cjs in the exec plugin.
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
exports.ideaText = ideaText;
exports.loopbackHub = loopbackHub;
exports.issueTitle = issueTitle;
exports.captureIdea = captureIdea;
const node_crypto_1 = require("node:crypto");
const fs = __importStar(require("node:fs"));
const path = __importStar(require("node:path"));
const scratchNotesStorage_1 = require("./scratchNotesStorage");
// The first line is the idea's title in the Hub, so the typed line goes first.
function ideaText(line, file, sessionTitle, issue, title) {
    const context = [file && `File: ${file}`, sessionTitle && `Claude session: ${sessionTitle}`, issue && ['Issue:', `#${issue}`, title].filter(Boolean).join(' ')].filter(Boolean);
    return [line.trim(), context.join('\n')].filter(Boolean).join('\n\n');
}
// The origin of a loopback http address, else undefined. URL has already normalised the host (127.1 -> 127.0.0.1).
function loopbackHub(address) {
    let url;
    try {
        url = new URL(address);
    }
    catch {
        return undefined;
    }
    const loopback = /^(localhost|\[::1\]|127\.\d+\.\d+\.\d+)$/.test(url.hostname);
    return url.protocol === 'http:' && loopback && !url.username && !url.password ? url.origin : undefined;
}
// `get` answers like GitHub's issue route. The note must not wait long for it or fail with it.
async function issueTitle(get, timeoutMs = 3000) {
    let timer;
    try {
        const late = new Promise(ok => { timer = setTimeout(ok, timeoutMs, undefined); });
        const title = (await Promise.race([get(), late]))?.title;
        return typeof title === 'string' ? title.replace(/\s+/g, ' ').trim() || undefined : undefined;
    }
    catch {
        return undefined;
    }
    finally {
        clearTimeout(timer);
    }
}
class Refused extends Error {
}
const EMPTY_VERSION = (0, node_crypto_1.createHash)('sha1').update('').digest('hex'); // the Hub's version of a new, empty idea
// No redirects: one could carry the note off this machine.
async function call(url, body) {
    const res = await fetch(url, {
        method: body === undefined ? 'GET' : 'POST',
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(5000),
    });
    if (!res.ok)
        throw new Refused(`the Hub answered ${res.status}`);
    return res.json();
}
const samePath = (a, b) => {
    const norm = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));
    return norm(a) === norm(b);
};
// The Hub knows a project by its registry name. An unregistered one is shown under General.
async function projectName(hub, folder) {
    if (!folder)
        return '';
    const rows = await call(`${hub}/api/state`);
    const match = folder.path !== undefined && Array.isArray(rows)
        ? rows.find(r => typeof r?.path === 'string' && typeof r.name === 'string' && samePath(r.path, folder.path))
        : undefined;
    return match?.name ?? folder.name;
}
// The Hub takes a new idea in two steps: create it empty, then fill it.
async function save(hub, folder, text) {
    const project = await projectName(hub, folder);
    const { id } = await call(`${hub}/api/ideas`, { project });
    if (typeof id !== 'string' || !/^[\w-]+$/.test(id))
        throw new Refused('the Hub gave no idea id');
    try {
        await call(`${hub}/api/ideas/${id}`, { text, version: EMPTY_VERSION });
    }
    catch (error) {
        // only removes the idea while it is still empty
        await call(`${hub}/api/ideas/${id}/delete`, { version: EMPTY_VERSION }).catch(() => { });
        throw error;
    }
    return project;
}
function keep({ line, text, keepDir, gitignoreRoot }) {
    (0, scratchNotesStorage_1.ensureDir)(keepDir);
    const file = path.join(keepDir, (0, scratchNotesStorage_1.buildNoteFilename)(`idea ${line.trim().slice(0, 40)}`, fs.readdirSync(keepDir)));
    fs.writeFileSync(file, `${text}\n`, { flag: 'wx' });
    if (gitignoreRoot) {
        try {
            (0, scratchNotesStorage_1.ensureGitignoreEntry)(gitignoreRoot);
        }
        catch { /* the note is kept; only git would list it */ }
    }
    return file;
}
// Saves to the Hub, else to a file. Rejects only when the file cannot be written either.
async function captureIdea(capture) {
    const hub = loopbackHub(capture.address);
    let reason = 'null.quickCapture.hubUrl is not a loopback http address';
    if (hub) {
        try {
            return { saved: true, project: await save(hub, capture.folder, capture.text) };
        }
        catch (error) {
            reason = error instanceof Refused ? error.message : 'the Hub could not be reached';
        }
    }
    return { saved: false, reason, file: keep(capture) };
}
//# sourceMappingURL=quickCapture.js.map