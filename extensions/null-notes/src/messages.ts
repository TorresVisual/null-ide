// Everything the webview may say to the extension host (no vscode import). The page shows
// untrusted notes, so the host acts only on what `parseMessage` returns. No message may
// start a process or carry a command to run.
export type HistoryCommand = 'undo' | 'redo';

export type ToHost =
    | { type: 'ready' }
    | { type: 'edit'; content: string; seq: number }
    | { type: 'history'; command: HistoryCommand }
    | { type: 'save' }
    | { type: 'asset-read'; id: number; src: string }
    | { type: 'asset-write'; id: number; mime: string; data: string }
    | { type: 'note-read'; id: number; path: string }
    | { type: 'diagram-dir'; id: number }
    | { type: 'diagram-read'; id: number; path: string }
    | { type: 'diagram-write'; id: number; path: string; content: string }
    | { type: 'code-check'; id: number; targets: Array<{ target: string; line: number | null }> }
    | { type: 'open'; kind: 'note' | 'code'; target: string; line: number | null }
    | { type: 'open-url'; url: string }
    | { type: 'export-page'; css: string; body: string }
    | { type: 'info' | 'error'; text: string };

const MAX_NOTICE = 500;
const MAX_PATH = 4096;
const MAX_TARGETS = 500;
const isId = (id: unknown): id is number => Number.isSafeInteger(id) && (id as number) >= 0;
const isPath = (value: unknown): value is string => typeof value === 'string' && value.length <= MAX_PATH;
const isLine = (line: unknown): line is number | null => line === null || (Number.isSafeInteger(line) && (line as number) >= 1);
// Base64 of the largest image the host stores (assets.ts MAX_ASSET_BYTES).
// The paginated note with its images inlined.
const MAX_EXPORT_CHARS = 200 * 1024 * 1024;
const MAX_DIAGRAM_CHARS = 20 * 1024 * 1024;
const MAX_ASSET_BASE64 = Math.ceil((20 * 1024 * 1024) / 3) * 4;

/** A copy of a well-formed message holding only its own fields, or undefined. */
export function parseMessage(message: unknown): ToHost | undefined {
    if (typeof message !== 'object' || message === null) return undefined;
    const { type, content, seq, command, text, id, src, mime, data, path, targets, kind, target, line, url, css, body } = message as Record<string, unknown>;
    switch (type) {
        case 'ready':
        case 'save':
            return { type };
        case 'edit':
            if (typeof content !== 'string' || typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 0) return undefined;
            return { type, content, seq };
        case 'asset-read':
            if (!Number.isSafeInteger(id) || (id as number) < 0 || typeof src !== 'string') return undefined;
            return { type, id: id as number, src };
        case 'asset-write':
            if (!Number.isSafeInteger(id) || (id as number) < 0 || typeof mime !== 'string' || typeof data !== 'string' || data.length > MAX_ASSET_BASE64) return undefined;
            return { type, id: id as number, mime, data };
        case 'diagram-dir':
            return isId(id) ? { type, id } : undefined;
        case 'diagram-read':
            return isId(id) && isPath(path) ? { type, id, path } : undefined;
        case 'diagram-write':
            // The host refuses a scene over its own limit; this only bounds the message.
            return isId(id) && isPath(path) && typeof content === 'string' && content.length <= MAX_DIAGRAM_CHARS ? { type, id, path, content } : undefined;
        case 'note-read':
            return isId(id) && isPath(path) ? { type, id, path } : undefined;
        case 'code-check': {
            if (!isId(id) || !Array.isArray(targets) || targets.length > MAX_TARGETS) return undefined;
            const clean: Array<{ target: string; line: number | null }> = [];
            for (const entry of targets as Array<Record<string, unknown> | null>) {
                if (typeof entry !== 'object' || entry === null || !isPath(entry.target) || !isLine(entry.line ?? null)) return undefined;
                clean.push({ target: entry.target, line: (entry.line ?? null) as number | null });
            }
            return { type, id, targets: clean };
        }
        case 'open':
            return (kind === 'note' || kind === 'code') && isPath(target) && isLine(line ?? null) ? { type, kind, target, line: (line ?? null) as number | null } : undefined;
        case 'open-url':
            // Web and mail links only: a note must not start a file, a script or a command.
            return isPath(url) && /^(https?|mailto):/i.test(url) ? { type, url } : undefined;
        case 'export-page':
            return typeof css === 'string' && typeof body === 'string' && css.length + body.length <= MAX_EXPORT_CHARS ? { type, css, body } : undefined;
        case 'history':
            return command === 'undo' || command === 'redo' ? { type, command } : undefined;
        case 'info':
        case 'error':
            if (typeof text !== 'string') return undefined;
            // Notifications render `[label](command:…)` links, and this text can quote the note.
            return { type, text: text.slice(0, MAX_NOTICE).replace(/\]\(/g, '] (') };
        default:
            return undefined;
    }
}
