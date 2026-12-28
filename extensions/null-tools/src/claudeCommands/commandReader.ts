'use strict';

import * as fs from 'fs';
import * as path from 'path';
import { linesOf, readRange } from '../claudeContext/transcriptReader';
import { CommandLog, MAX_COMMANDS, UNAVAILABLE, emptyLog, readCommands } from './commandLog';

// Read-only transcript access for the commands panel; fs errors become "no data".

export interface CommandFollow { file: string; offset: number; log: CommandLog }

const FIRST_WINDOW = 1024 * 1024;
const MAX_WINDOW = 16 * 1024 * 1024;
const MAX_SAVED = 20 * 1024 * 1024;

function read(file: string, start: number, end: number, midFile: boolean, previous?: CommandLog) {
  const buf = readRange(file, start, end);
  const { records, consumedBytes } = linesOf(buf, midFile);
  // Complete lines, not one of them JSON: not a format we know. (The cut-off first line
  // of a window that starts mid-file is not counted.)
  const from = midFile ? buf.indexOf(0x0a) + 1 : 0;
  // Only on first sight: later, a single truncated line is just skipped.
  const junk = !previous && !records.length && buf.subarray(from, consumedBytes).toString('utf8').trim() !== '';
  const log = junk ? UNAVAILABLE : readCommands(records, previous ?? emptyLog());
  return { offset: start + consumedBytes, log };
}

export function followCommands(file: string, previous?: CommandFollow): CommandFollow {
  try {
    const size = fs.statSync(file).size;
    if (previous && previous.file === file && size >= previous.offset) {
      if (size === previous.offset) return previous;
      return { file, ...read(file, previous.offset, size, false, previous.log) };
    }
    for (let win = FIRST_WINDOW; ; win *= 2) {
      const start = Math.max(0, size - win);
      const found = read(file, start, size, start > 0);
      if (start === 0 || win >= MAX_WINDOW || !found.log.available || found.log.commands.length >= MAX_COMMANDS) {
        return { file, ...found };
      }
    }
  } catch {
    return previous?.file === file ? previous : { file, offset: 0, log: emptyLog() };
  }
}

// The path comes from the transcript, so it must stay inside the folder of the transcripts.
export function readSavedOutput(saved: string, projectDir: string): string | undefined {
  try {
    // Checked as text first, so a path elsewhere (a network share) is never even touched.
    if (!path.resolve(saved).startsWith(path.resolve(projectDir) + path.sep)) return undefined;
    const real = fs.realpathSync(saved);
    const rel = path.relative(fs.realpathSync(projectDir), real);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return undefined;
    const st = fs.statSync(real);
    if (!st.isFile() || st.size > MAX_SAVED) return undefined;
    return fs.readFileSync(real, 'utf8');
  } catch {
    return undefined;
  }
}
