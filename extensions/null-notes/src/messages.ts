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
    | { type: 'info' | 'error'; text: string };

const MAX_NOTICE = 500;
// Base64 of the largest image the host stores (assets.ts MAX_ASSET_BYTES).
const MAX_ASSET_BASE64 = Math.ceil((20 * 1024 * 1024) / 3) * 4;

/** A copy of a well-formed message holding only its own fields, or undefined. */
export function parseMessage(message: unknown): ToHost | undefined {
    if (typeof message !== 'object' || message === null) return undefined;
    const { type, content, seq, command, text, id, src, mime, data } = message as Record<string, unknown>;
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
