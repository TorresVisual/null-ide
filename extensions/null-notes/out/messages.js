"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseMessage = parseMessage;
const MAX_NOTICE = 500;
// Base64 of the largest image the host stores (assets.ts MAX_ASSET_BYTES).
const MAX_ASSET_BASE64 = Math.ceil((20 * 1024 * 1024) / 3) * 4;
/** A copy of a well-formed message holding only its own fields, or undefined. */
function parseMessage(message) {
    if (typeof message !== 'object' || message === null)
        return undefined;
    const { type, content, seq, command, text, id, src, mime, data } = message;
    switch (type) {
        case 'ready':
        case 'save':
            return { type };
        case 'edit':
            if (typeof content !== 'string' || typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 0)
                return undefined;
            return { type, content, seq };
        case 'asset-read':
            if (!Number.isSafeInteger(id) || id < 0 || typeof src !== 'string')
                return undefined;
            return { type, id: id, src };
        case 'asset-write':
            if (!Number.isSafeInteger(id) || id < 0 || typeof mime !== 'string' || typeof data !== 'string' || data.length > MAX_ASSET_BASE64)
                return undefined;
            return { type, id: id, mime, data };
        case 'history':
            return command === 'undo' || command === 'redo' ? { type, command } : undefined;
        case 'info':
        case 'error':
            if (typeof text !== 'string')
                return undefined;
            // Notifications render `[label](command:…)` links, and this text can quote the note.
            return { type, text: text.slice(0, MAX_NOTICE).replace(/\]\(/g, '] (') };
        default:
            return undefined;
    }
}
//# sourceMappingURL=messages.js.map