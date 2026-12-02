// The workspace as the editor needs it for links (no vscode import): the note list for
// `[[links]]` and `![[embeds]]`, an embedded note's text, and which code links point at a
// file. Every path goes through `readablePath`, with the document's own path.
import { promises as fs } from 'fs';
import * as path from 'path';
import { readablePath } from './paths';

export interface NoteEntry {
    id: string;
    title: string;
    path: string;
    workspace: string;
    updatedAt: number;
}

export interface WorkspaceList {
    notes: NoteEntry[];
    /** `.canvas` and `.base` paths, so an embedded base is recognised. */
    canvases: string[];
}

export type CodeStatus = 'ok' | 'missing';

const SKIP = new Set(['node_modules']);
// ponytail: a plain walk capped at this many files; a huge repo gets a partial list.
// Upgrade to findFiles with a watcher-fed index if that bites.
const MAX_FILES = 20_000;
const NOTE_EXTENSIONS = new Set(['.md', '.base', '.canvas']);

export async function listWorkspace(root: string): Promise<WorkspaceList> {
    const out: WorkspaceList = { notes: [], canvases: [] };
    let seen = 0;
    const walk = async (dir: string): Promise<void> => {
        for (const entry of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
            if (++seen > MAX_FILES) return;
            if (entry.name.startsWith('.') || SKIP.has(entry.name)) continue;
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                await walk(full);
                continue;
            }
            const ext = path.extname(entry.name).toLowerCase();
            if (ext === '.md') {
                const stat = await fs.stat(full).catch(() => undefined);
                out.notes.push({ id: full, title: path.parse(entry.name).name, path: full, workspace: root, updatedAt: stat?.mtimeMs ?? 0 });
            } else if (ext === '.base' || ext === '.canvas') {
                out.canvases.push(full);
            }
        }
    };
    await walk(root);
    return out;
}

/** Which kind of file the webview asks to open: a note (or base) or a file of code. */
export type OpenKind = 'note' | 'code';

/** The real path of `target` if it may be opened, else undefined. A code target is relative to the workspace. */
export async function openablePath(kind: OpenKind, target: string, notePath: string, root: string): Promise<string | undefined> {
    if (kind === 'note' && !NOTE_EXTENSIONS.has(path.extname(target).toLowerCase())) return undefined;
    const real = await readablePath(path.resolve(kind === 'code' ? root : path.dirname(notePath), target), notePath, root);
    if (!real || !(await fs.stat(real).then(s => s.isFile(), () => false))) return undefined;
    return real;
}

/** An embedded note's text, or throws. */
export async function readNote(notePath: string, root: string, target: string): Promise<string> {
    const real = await openablePath('note', target, notePath, root);
    if (!real) throw new Error(`Not available: ${target}`);
    return fs.readFile(real, 'utf8');
}

/** One status per target, in order. A stale line is not checked (code-link warnings are out of scope). */
export function codeStatuses(root: string, notePath: string, targets: Array<{ target: string; line: number | null }>): Promise<CodeStatus[]> {
    return Promise.all(targets.map(async ({ target }) => ((await openablePath('code', target, notePath, root)) ? 'ok' : 'missing')));
}
