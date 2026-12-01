import { spawn } from 'node:child_process';
import { dirname, isAbsolute } from 'node:path';

/** Opens a .blend file in Blender. Returns undefined on success, otherwise the reason it failed. */
export async function launchBlender(
  file: string,
  configured: string,
  openDefault: () => PromiseLike<boolean>,
): Promise<string | undefined> {
  // The system runs scripts and programs it is asked to "open", and this editor can be assigned to other file types.
  if (!/\.blend$/i.test(file)) return `${file} is not a .blend file.`;
  // "Copy as path" in Explorer wraps the path in quotes.
  const program = configured.trim().replace(/^"(.*)"$/, '$1');
  try {
    if (!program) {
      return (await openDefault()) ? undefined : 'No program is associated with .blend files.';
    }
    // Windows would search the .blend file's folder first for a bare name, and that folder is not trusted.
    if (!isAbsolute(program)) return `${program} is not a full path.`;
    await new Promise<void>((resolve, reject) => {
      // Detached so Blender outlives the editor; the file's folder as cwd, so it never holds the install folder open.
      const child = spawn(program, [file], { cwd: dirname(file), detached: true, stdio: 'ignore', shell: false });
      child.once('error', reject);
      child.once('spawn', () => {
        child.unref();
        resolve();
      });
    });
    return undefined;
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    return program ? `${program} could not be started (${detail}).` : detail;
  }
}
