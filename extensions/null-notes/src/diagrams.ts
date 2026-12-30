// Diagrams of a note (no vscode import): the `Name.diagrams/` folder holds an `.excalidraw`
// scene and the `.svg` preview for each. Paths go through `readablePath` / `writablePath`,
// built from the document's own path. Nothing here deletes a file.
import { promises as fs } from 'fs';
import * as path from 'path';
import { readablePath, writablePath } from './paths';

export const MAX_DIAGRAM_BYTES = 20 * 1024 * 1024;

/** The note's diagrams folder, made if missing. Its path is what the app stores in the note. */
export async function diagramsDir(notePath: string): Promise<string> {
    const folder = path.join(path.dirname(notePath), `${path.parse(notePath).name}.diagrams`);
    // Checked as a file inside it, which also refuses a folder that is a link.
    if (!await writablePath(path.join(folder, 'probe.svg'), notePath)) throw new Error('Cannot write beside this note.');
    await fs.mkdir(folder, { recursive: true });
    return folder;
}

export async function readDiagram(notePath: string, root: string, file: string): Promise<string> {
    const real = await readablePath(file, notePath, root);
    // Diagram scenes and previews, and ink, which is `.svg`. Tested on where the path leads.
    if (!real || !/\.(excalidraw|svg)$/i.test(real)) throw new Error(`Not available: ${file}`);
    if ((await fs.stat(real)).size > MAX_DIAGRAM_BYTES) throw new Error(`Too large: ${file}`);
    return fs.readFile(real, 'utf8');
}

/** Replaces a scene or preview in the note's own diagrams folder. */
export async function writeDiagram(notePath: string, file: string, content: string): Promise<void> {
    if (Buffer.byteLength(content) > MAX_DIAGRAM_BYTES) throw new Error('The diagram is too large.');
    const own = path.join(path.dirname(notePath), `${path.parse(notePath).name}.diagrams`);
    const target = path.resolve(path.dirname(notePath), file);
    const real = /\.(excalidraw|svg)$/.test(target) && path.dirname(target) === own ? await writablePath(file, notePath) : undefined;
    if (!real) throw new Error('Cannot write this diagram.');
    await fs.mkdir(path.dirname(real), { recursive: true });
    await fs.writeFile(real, content);
}
