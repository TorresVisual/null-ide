"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EditBuffer = void 0;
// These keep their own undo.
const OWN_UNDO = 'input, textarea, .excalidraw';
// Typed text is sent after this long without typing, and at the latest after MAX_WAIT.
const PAUSE = 300;
const MAX_WAIT = 1000;
class EditBuffer {
    post;
    pending;
    since = 0;
    timer;
    seq = 0;
    /** The last shortcut was Ctrl+K, so the next one completes a workbench chord. */
    chord = false;
    constructor(post) {
        this.post = post;
    }
    typed(content) {
        if (this.pending === undefined)
            this.since = Date.now();
        this.pending = content;
        clearTimeout(this.timer);
        const wait = Math.min(PAUSE, this.since + MAX_WAIT - Date.now());
        this.timer = setTimeout(() => this.flush(), wait);
    }
    flush() {
        const content = this.pending;
        if (content === undefined)
            return;
        this.drop();
        this.post({ type: 'edit', content, seq: this.seq });
    }
    /** The host sent its document: anything unsent was typed over an older one. */
    reset(seq) {
        this.drop();
        this.seq = seq;
    }
    /** For a bubble-phase `keydown` on `document`: after the editor, before the webview forwards it. */
    keydown(event) {
        const typed = event.key.toLowerCase();
        if (typed === 'control' || typed === 'meta' || typed === 'shift')
            return;
        const second = this.chord;
        this.chord = false;
        // Ctrl+Alt is AltGr on Windows, which types characters.
        if (!(event.ctrlKey || event.metaKey) || event.altKey)
            return;
        // On a non-Latin layout the workbench goes by the key's position, so do the same.
        const key = typed.length === 1 && typed.charCodeAt(0) > 127 ? event.code.replace('Key', '').toLowerCase() : typed;
        if (!second && (key === 'z' || (key === 'y' && !event.shiftKey))) {
            event.stopPropagation();
            if (event.target?.closest?.(OWN_UNDO))
                return;
            event.preventDefault();
            this.flush();
            this.post({ type: 'history', command: key === 'y' || event.shiftKey ? 'redo' : 'undo' });
        }
        else if (!second && key === 's' && !event.shiftKey) {
            // Forwarded, the workbench could save before the edit arrives.
            event.stopPropagation();
            event.preventDefault();
            this.flush();
            this.post({ type: 'save' });
        }
        else {
            this.chord = !second && key === 'k';
            this.flush();
        }
    }
    drop() {
        clearTimeout(this.timer);
        this.pending = undefined;
    }
}
exports.EditBuffer = EditBuffer;
//# sourceMappingURL=editBuffer.js.map