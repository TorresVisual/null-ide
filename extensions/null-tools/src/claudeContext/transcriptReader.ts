'use strict';

import * as fs from 'fs';
import * as path from 'path';
import { parseAppendedLines } from '../followAlong';
import { ContextUsage, SessionInfo, latestTitle, readUsage, latestIssue, latestPrompt } from './claudeContext';

// Read-only transcript access. Every fs error becomes "no data"; nothing here writes.

export type SessionCache = Map<string, { mtimeMs: number; size: number; info: SessionInfo }>;
export interface FollowState { file: string; offset: number; usage?: ContextUsage; title?: string }

const TITLE_TAIL = 64 * 1024;
const FIRST_WINDOW = 256 * 1024;
const MAX_WINDOW = 8 * 1024 * 1024;

export function readRange(file: string, start: number, end: number): Buffer {
  const fd = fs.openSync(file, 'r');
  try {
    const buf = Buffer.alloc(end - start);
    const n = fs.readSync(fd, buf, 0, buf.length, start);
    return buf.subarray(0, n);
  } finally {
    fs.closeSync(fd);
  }
}

// Complete lines of buf; when the read started mid-file the leading partial line is dropped.
export function linesOf(buf: Buffer, midFile: boolean): { records: unknown[]; consumedBytes: number } {
  let skip = 0;
  if (midFile) {
    const nl = buf.indexOf(0x0a);
    if (nl === -1) return { records: [], consumedBytes: 0 };
    skip = nl + 1;
  }
  const { lines, consumedLength } = parseAppendedLines(buf.subarray(skip).toString('utf8'));
  const consumed = buf.subarray(skip).toString('utf8').slice(0, consumedLength);
  return { records: lines, consumedBytes: skip + Buffer.byteLength(consumed) };
}

function titleOf(file: string, size: number): string | undefined {
  const start = Math.max(0, size - TITLE_TAIL);
  const tail = latestTitle(linesOf(readRange(file, start, size), start > 0).records);
  if (tail !== undefined || start === 0) return tail;
  // ponytail: title records can sit outside the last 64 KB of a long session; scan the whole
  // file once (only when the tail has none and the file is new to the cache).
  const records: unknown[] = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.includes('-title"')) continue;
    try { records.push(JSON.parse(line)); } catch { /* skip */ }
  }
  return latestTitle(records);
}

// Reads the whole transcript: only for a user action, never on refresh.
export function issueOf(file: string): number | undefined {
  const records: unknown[] = [];
  try {
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      if (!line.includes('"type":"user"') || !line.includes('#')) continue;
      try { records.push(JSON.parse(line)); } catch { /* skip */ }
    }
  } catch {
    return undefined;
  }
  return latestIssue(records);
}

export function listSessions(projectDir: string, cache: SessionCache): SessionInfo[] {
  let entries: string[];
  try {
    entries = fs.readdirSync(projectDir);
  } catch {
    return [];
  }
  const out: SessionInfo[] = [];
  for (const name of entries) {
    if (!name.endsWith('.jsonl')) continue;
    const file = path.join(projectDir, name);
    try {
      const st = fs.statSync(file);
      if (!st.isFile()) continue;
      const hit = cache.get(file);
      if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) {
        out.push(hit.info);
        continue;
      }
      const tailTitle = linesOf(readRange(file, Math.max(0, st.size - TITLE_TAIL), st.size), st.size > TITLE_TAIL).records;
      const title = latestTitle(tailTitle) ?? (hit ? hit.info.title : titleOf(file, st.size));
      const prompt = title === undefined ? latestPrompt(tailTitle) : undefined;
      const info: SessionInfo = { sessionId: name.slice(0, -'.jsonl'.length), file, title, prompt, mtimeMs: st.mtimeMs };
      cache.set(file, { mtimeMs: st.mtimeMs, size: st.size, info });
      out.push(info);
    } catch {
      continue;
    }
  }
  return out;
}

export function advance(file: string, prev: FollowState | undefined): FollowState {
  let size: number;
  try {
    size = fs.statSync(file).size;
  } catch {
    return { file, offset: 0 };
  }
  try {
    if (prev && prev.file === file && size >= prev.offset) {
      if (size === prev.offset) return prev;
      const { records, consumedBytes } = linesOf(readRange(file, prev.offset, size), false);
      return {
        file,
        offset: prev.offset + consumedBytes,
        usage: readUsage(records, prev.usage),
        title: latestTitle(records, prev.title),
      };
    }
    // First sight (or the file shrank): read the tail, doubling until a reply is found.
    for (let win = FIRST_WINDOW; ; win *= 2) {
      const start = Math.max(0, size - win);
      const { records, consumedBytes } = linesOf(readRange(file, start, size), start > 0);
      const usage = readUsage(records);
      if (usage || start === 0 || win >= MAX_WINDOW) {
        return { file, offset: start + consumedBytes, usage, title: latestTitle(records) ?? titleOf(file, size) };
      }
    }
  } catch {
    return { file, offset: prev?.file === file ? prev.offset : 0, usage: prev?.usage, title: prev?.title };
  }
}
