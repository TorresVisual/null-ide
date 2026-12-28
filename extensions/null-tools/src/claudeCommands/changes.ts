'use strict';

import { Command, Edit } from './commandLog';

// Which files changed while a command ran. Pure: the host feeds the watcher events in.

interface Change { path: string; deleted: boolean; at: number }
export interface ChangedFile { path: string; deleted: boolean }
export type FilesResult =
  | { known: true; source: 'claude' | 'watcher'; files: ChangedFile[]; more: number; shared: boolean }
  | { known: false; reason: string };

const LATE_MS = 1500; // watcher events arrive after the write
const LONGEST_MS = 10 * 60_000; // the longest a command runs in the foreground by default

const same = (path: string) => path.replace(/\\/g, '/').toLowerCase();

export class ChangeLog {
  private readonly changes: Change[] = [];

  // `since`: from this moment on, every change is in the log.
  constructor(public since: number, private readonly cap = 5000) {}

  add(path: string, deleted: boolean, at: number): void {
    this.changes.push({ path, deleted, at });
    if (this.changes.length > this.cap) this.since = Math.max(this.since, this.changes.shift()!.at + 1);
  }

  between(from: number, to: number): ChangedFile[] {
    const out = new Map<string, boolean>();
    for (const c of this.changes) if (c.at >= from && c.at < to) out.set(c.path, c.deleted);
    return [...out].map(([path, deleted]) => ({ path, deleted }));
  }
}

function endOf(c: Command, now: number): number {
  return c.endedAt ?? (c.status === 'running' ? now : c.startedAt);
}

export function filesFor(command: Command, all: Command[], log: ChangeLog | undefined, now: number, edits: Edit[] = []): FilesResult {
  const own = command.claudeFiles;
  if (own) {
    const files = [...own.files.map(path => ({ path, deleted: false })), ...own.deleted.map(path => ({ path, deleted: true }))];
    return { known: true, source: 'claude', files, more: own.more, shared: false };
  }
  const unknown = (reason: string): FilesResult => ({ known: false, reason });
  if (command.status === 'background') return unknown('it runs in the background');
  if (command.status === 'noResult') return unknown('no result was recorded');
  if (!log) return unknown('the files are not watched');
  if (command.startedAt < log.since) return unknown('it started before this window was watching, or its changes are no longer held');
  if (command.status === 'running' && now - command.startedAt > LONGEST_MS) return unknown('it has had no result for over ten minutes');
  const end = endOf(command, now);
  const others = all.filter(c => c.id !== command.id);
  if (others.some(c => c.startedAt < end && endOf(c, now) > command.startedAt)) {
    return unknown('another command ran at the same time');
  }
  const next = Math.min(...others.filter(c => c.startedAt >= end).map(c => c.startedAt), Infinity);
  const until = Math.min(end + LATE_MS, next);
  const edited = new Set(edits.filter(e => e.at >= command.startedAt && e.at < end + LATE_MS).map(e => same(e.path)));
  const files = log.between(command.startedAt, until).filter(f => !edited.has(same(f.path)));
  // A background command has no known end, so it may still have been writing.
  const shared = others.some(c => c.status === 'background' && c.startedAt < end);
  return { known: true, source: 'watcher', files, more: 0, shared };
}
