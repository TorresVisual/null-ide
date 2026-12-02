// The page of the custom editor: mounts the app's editor (../app, embed entry) and connects
// it to the extension host.
import { mountEditor, type EditorHost, type EmbeddedEditor } from '../app/src/embed';
import type { ToWebview } from '../src/documentSync';
import { EditBuffer } from '../src/editBuffer';
import './readonly.css';
import { Outline } from './outline';
import { renderPages, type PdfHeaders } from './pdfExport';
import { sidecarBackend } from '../src/sidecarBackend';
import type { ToHost } from '../src/messages';
import type { SetupMessage } from '../src/settings';
import type { NoteEntry } from '../src/workspaceNotes';

declare function acquireVsCodeApi(): { postMessage(message: ToHost): void };

const vscode = acquireVsCodeApi();
const post = (message: ToHost) => vscode.postMessage(message);
const buffer = new EditBuffer(post);

let setup: Extract<SetupMessage, { type: 'setup' }> | undefined;
let editor: EmbeddedEditor | undefined;
const outline = new Outline(document.getElementById('outline') as HTMLElement, () => document.querySelector('.editor-pane'));
const showOutline = (settings: Record<string, unknown>) => outline.update({ shown: settings.outline !== false });

// The workspace's notes and bases, pushed by the host.
let notes: NoteEntry[] = [];
let canvases: string[] = [];

// Image reads and writes are answered by the host, which checks every path.
type AssetReply = { type: 'asset'; id: number } & ({ ok: true; value: string } | { ok: false; error: string });
const pending = new Map<number, { resolve(value: string): void; reject(error: Error): void }>();
let nextId = 0;
const ask = (message: { type: 'asset-read'; src: string } | { type: 'asset-write'; mime: string; data: string } | { type: 'note-read'; path: string } | { type: 'diagram-dir' } | { type: 'diagram-read'; path: string } | { type: 'diagram-write'; path: string; content: string } | { type: 'code-check'; targets: Array<{ target: string; line: number | null }> }) =>
    new Promise<string>((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        post({ ...message, id });
    });

const toBase64 = (bytes: number[]) => {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.slice(i, i + 0x8000));
    return btoa(binary);
};

const host: EditorHost = {
    backend: {
        ...sidecarBackend(ask),
        read_note_asset: ({ relative }) => ask({ type: 'asset-read', src: String(relative) }),
        ensure_diagrams_dir: () => ask({ type: 'diagram-dir' }),
        read_diagram: ({ path }) => ask({ type: 'diagram-read', path: String(path) }),
        write_diagram: async ({ path, content }) => void (await ask({ type: 'diagram-write', path: String(path), content: String(content) })),
        open_note: ({ path }) => ask({ type: 'note-read', path: String(path) }),
        resolve_code_links: async ({ targets }) => JSON.parse(await ask({ type: 'code-check', targets: targets as Array<{ target: string; line: number | null }> })),
        open_in_editor: async ({ target, line }) => post({ type: 'open', kind: 'code', target: String(target), line: typeof line === 'number' ? line : null }),
        write_note_asset: ({ mime, data }) => ask({ type: 'asset-write', mime: String(mime), data: toBase64(data as number[]) }),
    },
    onChange: content => {
        outline.update({ content });
        buffer.typed(content);
    },
    openNote: path => post({ type: 'open', kind: 'note', target: path, line: null }),
    openUrl: async url => post({ type: 'open-url', url }),
    // Only features the IDE leaves out ask for confirmation.
    confirm: async () => {
        post({ type: 'error', text: 'Not available in this editor.' });
        return false;
    },
    message: async text => post({ type: 'info', text }),
    showError: text => post({ type: 'error', text }),
};

type Listing = { type: 'notes'; notes: NoteEntry[]; canvases: string[] };
window.addEventListener('message', ({ data }: MessageEvent<ToWebview | SetupMessage | AssetReply | Listing | { type: 'export-pdf'; title: string; locale: string; show: PdfHeaders } | { type: 'files'; paths: string[] }>) => {
    if (data.type === 'notes') {
        ({ notes, canvases } = data);
        editor?.update({ notes, canvases });
    } else if (data.type === 'export-pdf') {
        const pane = document.querySelector<HTMLElement>('.editor-pane');
        if (!pane) return;
        renderPages(pane, data.title, data.locale, data.show).then(
            page => post({ type: 'export-page', ...page }),
            (error: unknown) => post({ type: 'error', text: `Export failed: ${error instanceof Error ? error.message : String(error)}` }),
        );
    } else if (data.type === 'files') {
        editor?.filesChanged(data.paths);
    } else if (data.type === 'asset') {
        const waiting = pending.get(data.id);
        pending.delete(data.id);
        if (data.ok) waiting?.resolve(data.value);
        else waiting?.reject(new Error(data.error));
    } else if (data.type === 'setup') {
        setup = data;
        showOutline(data.settings);
    } else if (data.type === 'settings' && setup) {
        setup = { ...setup, settings: data.settings };
        showOutline(data.settings);
        editor?.update({ settings: data.settings });
    } else if (data.type === 'doc' && setup) {
        buffer.reset(data.seq);
        outline.update({ content: data.content });
        if (editor) editor.update({ content: data.content });
        else editor = mountEditor(document.getElementById('editor') as HTMLElement, host, { ...setup, content: data.content, notes, canvases });
    }
});

document.addEventListener('keydown', event => buffer.keydown(event));
// Focus moving into the workbench, such as to a menu or the text editor.
window.addEventListener('blur', () => buffer.flush());

post({ type: 'ready' });
