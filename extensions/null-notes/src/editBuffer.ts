// Webview side of the editor sync (no DOM or vscode import): holds typed text until a pause,
// and sends it before any shortcut reaches the workbench.
import type { HistoryCommand } from './documentSync';

export type ToHost =
    | { type: 'ready' }
    | { type: 'edit'; content: string; seq: number }
    | { type: 'history'; command: HistoryCommand }
    | { type: 'save' }
    | { type: 'info' | 'error'; text: string };

export interface KeyPress {
    key: string;
    /** The physical key, such as `KeyZ`. */
    code: string;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
    target: unknown;
    stopPropagation(): void;
    preventDefault(): void;
}

// These keep their own undo.
const OWN_UNDO = 'input, textarea, .excalidraw';
// Typed text is sent after this long without typing, and at the latest after MAX_WAIT.
const PAUSE = 300;
const MAX_WAIT = 1000;

export class EditBuffer {
    private pending: string | undefined;
    private since = 0;
    private timer: ReturnType<typeof setTimeout> | undefined;
    private seq = 0;
    /** The last shortcut was Ctrl+K, so the next one completes a workbench chord. */
    private chord = false;

    constructor(private readonly post: (message: ToHost) => void) {}

    typed(content: string): void {
        if (this.pending === undefined) this.since = Date.now();
        this.pending = content;
        clearTimeout(this.timer);
        const wait = Math.min(PAUSE, this.since + MAX_WAIT - Date.now());
        this.timer = setTimeout(() => this.flush(), wait);
    }

    flush(): void {
        const content = this.pending;
        if (content === undefined) return;
        this.drop();
        this.post({ type: 'edit', content, seq: this.seq });
    }

    /** The host sent its document: anything unsent was typed over an older one. */
    reset(seq: number): void {
        this.drop();
        this.seq = seq;
    }

    /** For a bubble-phase `keydown` on `document`: after the editor, before the webview forwards it. */
    keydown(event: KeyPress): void {
        const typed = event.key.toLowerCase();
        if (typed === 'control' || typed === 'meta' || typed === 'shift') return;
        const second = this.chord;
        this.chord = false;
        // Ctrl+Alt is AltGr on Windows, which types characters.
        if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
        // On a non-Latin layout the workbench goes by the key's position, so do the same.
        const key = typed.length === 1 && typed.charCodeAt(0) > 127 ? event.code.replace('Key', '').toLowerCase() : typed;
        if (!second && (key === 'z' || (key === 'y' && !event.shiftKey))) {
            event.stopPropagation();
            if ((event.target as { closest?(selector: string): unknown } | null)?.closest?.(OWN_UNDO)) return;
            event.preventDefault();
            this.flush();
            this.post({ type: 'history', command: key === 'y' || event.shiftKey ? 'redo' : 'undo' });
        } else if (!second && key === 's' && !event.shiftKey) {
            // Forwarded, the workbench could save before the edit arrives.
            event.stopPropagation();
            event.preventDefault();
            this.flush();
            this.post({ type: 'save' });
        } else {
            this.chord = !second && key === 'k';
            this.flush();
        }
    }

    private drop(): void {
        clearTimeout(this.timer);
        this.pending = undefined;
    }
}
