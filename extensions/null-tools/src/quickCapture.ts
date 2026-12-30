// Quick capture (#206): one typed line becomes an idea in the exec Hub's Notes page. No vscode import.
// The Hub server is plugin/hub/hub.cjs in the exec plugin.

import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { buildNoteFilename, ensureDir, ensureGitignoreEntry } from './scratchNotesStorage';

// The first line is the idea's title in the Hub, so the typed line goes first.
export function ideaText(line: string, file?: string, sessionTitle?: string, issue?: number, title?: string): string {
  const context = [file && `File: ${file}`, sessionTitle && `Claude session: ${sessionTitle}`, issue && ['Issue:', `#${issue}`, title].filter(Boolean).join(' ')].filter(Boolean);
  return [line.trim(), context.join('\n')].filter(Boolean).join('\n\n');
}

// The origin of a loopback http address, else undefined. URL has already normalised the host (127.1 -> 127.0.0.1).
export function loopbackHub(address: string): string | undefined {
  let url: URL;
  try { url = new URL(address); } catch { return undefined; }
  const loopback = /^(localhost|\[::1\]|127\.\d+\.\d+\.\d+)$/.test(url.hostname);
  return url.protocol === 'http:' && loopback && !url.username && !url.password ? url.origin : undefined;
}

// `get` answers like GitHub's issue route. The note must not wait long for it or fail with it.
export async function issueTitle(get: () => Promise<unknown>, timeoutMs = 3000): Promise<string | undefined> {
  let timer: NodeJS.Timeout | undefined;
  try {
    const late = new Promise<undefined>(ok => { timer = setTimeout(ok, timeoutMs, undefined); });
    const title = (await Promise.race([get(), late]) as { title?: unknown } | undefined)?.title;
    return typeof title === 'string' ? title.replace(/\s+/g, ' ').trim() || undefined : undefined;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

export interface Capture {
  address: string;
  line: string; // what was typed; names the fallback file
  text: string; // the whole note
  folder?: { path?: string; name: string }; // the open project; path only for a local folder
  keepDir: string; // where the note goes when the Hub does not take it
  gitignoreRoot?: string;
}

export type CaptureResult = { saved: true; project: string } | { saved: false; reason: string; file: string };

class Refused extends Error {}

const EMPTY_VERSION = createHash('sha1').update('').digest('hex'); // the Hub's version of a new, empty idea

// No redirects: one could carry the note off this machine.
async function call(url: string, body?: unknown): Promise<unknown> {
  const res = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Refused(`the Hub answered ${res.status}`);
  return res.json();
}

const samePath = (a: string, b: string): boolean => {
  const norm = (p: string) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));
  return norm(a) === norm(b);
};

// The Hub knows a project by its registry name. An unregistered one is shown under General.
async function projectName(hub: string, folder: Capture['folder']): Promise<string> {
  if (!folder) return '';
  const rows = await call(`${hub}/api/state`);
  const match = folder.path !== undefined && Array.isArray(rows)
    ? rows.find(r => typeof r?.path === 'string' && typeof r.name === 'string' && samePath(r.path, folder.path!))
    : undefined;
  return match?.name ?? folder.name;
}

// The Hub takes a new idea in two steps: create it empty, then fill it.
async function save(hub: string, folder: Capture['folder'], text: string): Promise<string> {
  const project = await projectName(hub, folder);
  const { id } = await call(`${hub}/api/ideas`, { project }) as { id?: unknown };
  if (typeof id !== 'string' || !/^[\w-]+$/.test(id)) throw new Refused('the Hub gave no idea id');
  try {
    await call(`${hub}/api/ideas/${id}`, { text, version: EMPTY_VERSION });
  } catch (error) {
    // only removes the idea while it is still empty
    await call(`${hub}/api/ideas/${id}/delete`, { version: EMPTY_VERSION }).catch(() => {});
    throw error;
  }
  return project;
}

function keep({ line, text, keepDir, gitignoreRoot }: Capture): string {
  ensureDir(keepDir);
  const file = path.join(keepDir, buildNoteFilename(`idea ${line.trim().slice(0, 40)}`, fs.readdirSync(keepDir)));
  fs.writeFileSync(file, `${text}\n`, { flag: 'wx' });
  if (gitignoreRoot) {
    try { ensureGitignoreEntry(gitignoreRoot); } catch { /* the note is kept; only git would list it */ }
  }
  return file;
}

// Saves to the Hub, else to a file. Rejects only when the file cannot be written either.
export async function captureIdea(capture: Capture): Promise<CaptureResult> {
  const hub = loopbackHub(capture.address);
  let reason = 'null.quickCapture.hubUrl is not a loopback http address';
  if (hub) {
    try {
      return { saved: true, project: await save(hub, capture.folder, capture.text) };
    } catch (error) {
      reason = error instanceof Refused ? error.message : 'the Hub could not be reached';
    }
  }
  return { saved: false, reason, file: keep(capture) };
}
