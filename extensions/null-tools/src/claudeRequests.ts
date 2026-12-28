'use strict';

// Requests from a local tool to open a prefilled Claude tab (#224). Every window reads the same
// directory, so a request is claimed before it is acted on.

import { promises as fs } from 'node:fs';
import path from 'node:path';

const MAX_AGE_MS = 60_000;
const MAX_PROMPT_LENGTH = 200;
// Control characters, the two Unicode line separators, and invisible or text-reversing characters.
const UNSAFE_PROMPT = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\p{Cf}]/u;

export interface ClaudeRequestHost {
  /** The window's folder, when it has exactly one local folder and no workspace file. */
  folder: string | undefined;
  now: () => number;
  open: (prompt: string) => Promise<void>;
  showError: (message: string) => void;
}

interface ClaudeRequest {
  folder: string;
  prompt: string;
  created: number;
}

export async function processClaudeRequests(dir: string, host: ClaudeRequestHost): Promise<void> {
  let names: string[];
  try { names = await fs.readdir(dir); } catch { return; }
  for (const name of names) {
    const file = path.join(dir, name);
    // One locked or odd file must not stop the others.
    try {
      if (name.endsWith('.claim')) {
        if (await isOld(file, host.now())) await fs.rm(file, { force: true });
      } else if (name.endsWith('.json')) {
        await processRequest(file, host);
      }
    } catch (error) {
      console.error('claude requests:', file, error);
    }
  }
}

async function processRequest(file: string, host: ClaudeRequestHost): Promise<void> {
  let text: string;
  try { text = await fs.readFile(file, 'utf8'); } catch { return; }
  const request = parse(text);
  if (!request) {
    // The tool may still be writing it.
    if (await isOld(file, host.now())) await fs.rm(file, { force: true });
    return;
  }
  const expired = Math.abs(host.now() - request.created) > MAX_AGE_MS;
  if (expired || request.prompt.length > MAX_PROMPT_LENGTH || UNSAFE_PROMPT.test(request.prompt)) {
    await fs.rm(file, { force: true });
    return;
  }
  if (!host.folder || folderKey(request.folder) !== folderKey(host.folder)) return;
  if (!await claim(file)) return;
  try {
    await host.open(request.prompt);
  } catch (error) {
    host.showError(`Could not open the requested Claude tab: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function parse(text: string): ClaudeRequest | undefined {
  try {
    const value = JSON.parse(text) as Partial<ClaudeRequest> | null;
    if (typeof value?.folder !== 'string' || !path.isAbsolute(value.folder)) return undefined;
    if (typeof value.prompt !== 'string' || typeof value.created !== 'number') return undefined;
    return value as ClaudeRequest;
  } catch {
    return undefined;
  }
}

function folderKey(folder: string): string {
  const resolved = path.resolve(folder);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

// Two processes can both succeed in deleting one file on Windows, so the delete happens under an
// exclusively created marker, and only the window that finds the file still there has claimed it.
async function claim(file: string): Promise<boolean> {
  const marker = `${file}.claim`;
  try { await fs.writeFile(marker, '', { flag: 'wx' }); } catch { return false; }
  try {
    await fs.unlink(file);
    return true;
  } catch {
    return false;
  } finally {
    // A marker left behind is swept once old; failing here would lose the claimed request.
    await fs.rm(marker, { force: true }).catch(() => {});
  }
}

async function isOld(file: string, now: number): Promise<boolean> {
  try { return now - (await fs.stat(file)).mtimeMs > MAX_AGE_MS; } catch { return false; }
}

/** The folder `Null.exe <folder>` would bring this window forward for, if there is one. */
export function windowFolder(
  workspaceFile: unknown,
  folders: readonly { uri: { scheme: string; fsPath: string } }[] | undefined,
): string | undefined {
  if (workspaceFile || folders?.length !== 1 || folders[0].uri.scheme !== 'file') return undefined;
  return folders[0].uri.fsPath;
}
