"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseMessage = parseMessage;
const MAX_NOTICE = 500;
/** A copy of a well-formed message holding only its own fields, or undefined. */
function parseMessage(message) {
    if (typeof message !== 'object' || message === null)
        return undefined;
    const { type, content, seq, command, text } = message;
    switch (type) {
        case 'ready':
        case 'save':
            return { type };
        case 'edit':
            if (typeof content !== 'string' || typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 0)
                return undefined;
            return { type, content, seq };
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