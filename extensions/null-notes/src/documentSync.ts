// Host side of the editor sync (no vscode import). The TextDocument is the source of truth:
// the webview holds an LF copy of it and sends the whole text after the person types.

export interface Position { line: number; character: number }
export type HistoryCommand = 'undo' | 'redo';
export type ToWebview = { type: 'doc'; content: string; seq: number };

export interface DocumentPort {
    text(): string;
    /** Whether `undo` and `redo` would reach this document right now. */
    isActive(): boolean;
    replace(start: Position, end: Position, insert: string): PromiseLike<boolean>;
    run(command: HistoryCommand): PromiseLike<unknown>;
    save(): PromiseLike<unknown>;
    post(message: ToWebview): void;
}

const toLf = (text: string) => text.replace(/\r\n?/g, '\n');
const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff;
const isLowSurrogate = (code: number) => code >= 0xdc00 && code <= 0xdfff;

// Smallest single replacement turning `a` into `b`. Its ends never fall inside a surrogate
// pair, because VS Code moves such a position and the character would be doubled.
function diffChange(a: string, b: string) {
    const max = Math.min(a.length, b.length);
    let start = 0;
    while (start < max && a[start] === b[start]) start++;
    let endA = a.length;
    let endB = b.length;
    while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
    if (start > 0 && isHighSurrogate(a.charCodeAt(start - 1))) start--;
    if (endA < a.length && isLowSurrogate(a.charCodeAt(endA))) { endA++; endB++; }
    return { from: start, to: endA, insert: b.slice(start, endB) };
}

function positionAt(text: string, offset: number): Position {
    const lines = text.slice(0, offset).split('\n');
    const last = lines.pop() ?? '';
    return { line: lines.length, character: last.length };
}

export class DocumentSync {
    /** The text the webview has. A document that differs was changed by someone else. */
    private known: string | undefined;
    /** Counts the texts sent over the webview's head. An edit based on an older one lost the race. */
    private seq = 0;
    private queue: Promise<unknown> = Promise.resolve();
    /** The document's text at the last change event. */
    private seen: string;

    constructor(private readonly port: DocumentPort) {
        this.seen = toLf(port.text());
    }

    /** Messages are handled one at a time, so an undo never overtakes the edit sent before it. */
    receive(message: unknown): Promise<void> {
        const step = this.queue.then(() => this.handle(message));
        this.queue = step.catch(() => undefined);
        return step;
    }

    documentChanged(): void {
        const content = toLf(this.port.text());
        // A change of the dirty state is an event too, and can arrive while an edit is on its way.
        if (content === this.seen) return;
        this.seen = content;
        if (content !== this.known) this.overrule(content);
    }

    /** Sends a text the webview did not write: what it has not sent yet is dropped. */
    private overrule(content: string): void {
        this.known = content;
        this.seq++;
        this.port.post({ type: 'doc', content, seq: this.seq });
    }

    private async handle(message: unknown): Promise<void> {
        if (typeof message !== 'object' || message === null) return;
        const { type, content, seq, command } = message as Record<string, unknown>;
        switch (type) {
            case 'ready':
                this.known = toLf(this.port.text());
                this.port.post({ type: 'doc', content: this.known, seq: this.seq });
                break;
            case 'edit':
                if (typeof content === 'string' && seq === this.seq) await this.apply(toLf(content));
                break;
            case 'history':
                if ((command === 'undo' || command === 'redo') && this.port.isActive()) await this.port.run(command);
                break;
            case 'save':
                await this.port.save();
                break;
        }
    }

    private async apply(content: string): Promise<void> {
        const current = toLf(this.port.text());
        if (content === current) return;
        const { from, to, insert } = diffChange(current, content);
        this.known = content;
        if (await this.port.replace(positionAt(current, from), positionAt(current, to), insert)) return;
        this.overrule(toLf(this.port.text()));
    }
}
