// PDF export (no vscode import): the webview paginates the note into a script-free page, an
// installed Edge or Chrome prints it headlessly, and anything that goes wrong falls back to
// opening that page in the user's browser (#181, spike #162).
import { execFile } from 'child_process';
import { promises as fs } from 'fs';
import * as path from 'path';
import { pathToFileURL } from 'url';

const MAX_TITLE = 60;
const PRINT_TIMEOUT_MS = 60_000;

/** The title the app gives an export: the first heading, else the first non-empty line, cut at 60 characters. */
export function titleFromContent(markdown: string): string {
    const body = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n|$)/, '');
    const lines = body.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    const heading = lines.find(line => /^#{1,6}\s/.test(line));
    const line = heading ? heading.replace(/^#{1,6}\s+/, '').replace(/\s+#+$/, '') : lines[0] ?? 'Untitled';
    return [...line].slice(0, MAX_TITLE).join('');
}

/** Edge, then Chrome on Windows; Chrome, Chromium or Edge on PATH on Linux. */
export function findBrowser(
    platform: NodeJS.Platform,
    env: Record<string, string | undefined>,
    exists: (file: string) => boolean,
): string | undefined {
    const candidates: string[] = [];
    if (platform === 'win32') {
        const roots = [env['ProgramFiles(x86)'], env.ProgramFiles, env.LOCALAPPDATA].filter((r): r is string => !!r);
        for (const root of roots) candidates.push(path.win32.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
        for (const root of roots) candidates.push(path.win32.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'));
    } else if (platform === 'linux') {
        for (const dir of (env.PATH ?? '').split(':').filter(Boolean)) {
            for (const name of ['google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge']) candidates.push(path.posix.join(dir, name));
        }
    }
    return candidates.find(exists);
}

/** The page the browser prints. The CSP is ours: the webview sends only styles and markup. */
export function printDocument(css: string, body: string, title: string): string {
    const csp = `default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:`;
    const safeTitle = title.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    // A policy cannot stop a meta refresh or a base from moving the page, so those tags become text.
    body = body.replace(/<(meta|base)\b/gi, '&lt;$1');
    return `<!doctype html>
<html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><title>${safeTitle}</title>
<style>${css.replace(/<\/style/gi, '<\\/style')}</style></head><body>${body}</body></html>`;
}

type Run = (file: string, args: string[], options: { timeout: number }, done: (error: Error | null) => void) => unknown;

/**
 * Has `browser` print `htmlFile` to `pdfFile`, or throws. The exit code is not trusted (printing
 * into a missing folder exits 0 and writes nothing), and an old file must not pass for success.
 */
export async function printToPdf(browser: string, htmlFile: string, pdfFile: string, profileDir: string, run: Run = execFile): Promise<void> {
    await fs.rm(pdfFile, { force: true });
    const args = [
        '--headless=new', '--disable-gpu', '--no-first-run', '--disable-extensions',
        `--user-data-dir=${profileDir}`, '--no-pdf-header-footer', `--print-to-pdf=${pdfFile}`,
        pathToFileURL(htmlFile).href,
    ];
    await new Promise<void>((resolve, reject) => run(browser, args, { timeout: PRINT_TIMEOUT_MS }, error => (error ? reject(error) : resolve())));
    const size = await fs.stat(pdfFile).then(s => s.size, () => 0);
    if (size === 0) throw new Error('The browser wrote no PDF.');
}
