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
exports.titleFromContent = titleFromContent;
exports.findBrowser = findBrowser;
exports.printDocument = printDocument;
exports.printToPdf = printToPdf;
// PDF export (no vscode import): the webview paginates the note into a script-free page, an
// installed Edge or Chrome prints it headlessly, and anything that goes wrong falls back to
// opening that page in the user's browser (#181, spike #162).
const child_process_1 = require("child_process");
const fs_1 = require("fs");
const path = __importStar(require("path"));
const url_1 = require("url");
const MAX_TITLE = 60;
const PRINT_TIMEOUT_MS = 60_000;
/** The title the app gives an export: the first heading, else the first non-empty line, cut at 60 characters. */
function titleFromContent(markdown) {
    const body = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n|$)/, '');
    const lines = body.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const heading = lines.find(line => /^#{1,6}\s/.test(line));
    const line = heading ? heading.replace(/^#{1,6}\s+/, '').replace(/\s+#+$/, '') : lines[0] ?? 'Untitled';
    return [...line].slice(0, MAX_TITLE).join('');
}
/** Edge, then Chrome on Windows; Chrome, Chromium or Edge on PATH on Linux. */
function findBrowser(platform, env, exists) {
    const candidates = [];
    if (platform === 'win32') {
        const roots = [env['ProgramFiles(x86)'], env.ProgramFiles, env.LOCALAPPDATA].filter((r) => !!r);
        for (const root of roots)
            candidates.push(path.win32.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
        for (const root of roots)
            candidates.push(path.win32.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'));
    }
    else if (platform === 'linux') {
        for (const dir of (env.PATH ?? '').split(':').filter(Boolean)) {
            for (const name of ['google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge'])
                candidates.push(path.posix.join(dir, name));
        }
    }
    return candidates.find(exists);
}
/** The page the browser prints. The CSP is ours: the webview sends only styles and markup. */
function printDocument(css, body, title) {
    const csp = `default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:`;
    const safeTitle = title.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    // A policy cannot stop a meta refresh or a base from moving the page, so those tags become text.
    body = body.replace(/<(meta|base)\b/gi, '&lt;$1');
    return `<!doctype html>
<html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><title>${safeTitle}</title>
<style>${css.replace(/<\/style/gi, '<\\/style')}</style></head><body>${body}</body></html>`;
}
/**
 * Has `browser` print `htmlFile` to `pdfFile`, or throws. The exit code is not trusted (printing
 * into a missing folder exits 0 and writes nothing), and an old file must not pass for success.
 */
async function printToPdf(browser, htmlFile, pdfFile, profileDir, run = child_process_1.execFile) {
    await fs_1.promises.rm(pdfFile, { force: true });
    const args = [
        '--headless=new', '--disable-gpu', '--no-first-run', '--disable-extensions',
        `--user-data-dir=${profileDir}`, '--no-pdf-header-footer', `--print-to-pdf=${pdfFile}`,
        (0, url_1.pathToFileURL)(htmlFile).href,
    ];
    await new Promise((resolve, reject) => run(browser, args, { timeout: PRINT_TIMEOUT_MS }, error => (error ? reject(error) : resolve())));
    const size = await fs_1.promises.stat(pdfFile).then(s => s.size, () => 0);
    if (size === 0)
        throw new Error('The browser wrote no PDF.');
}
//# sourceMappingURL=pdf.js.map