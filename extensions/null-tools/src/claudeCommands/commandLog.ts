'use strict';

// Pure parser of the Bash / PowerShell calls in a Claude Code transcript: no `vscode`, no fs.
// The format is undocumented: a record that no longer has the expected shape makes the whole
// log unavailable, so the panel never shows wrong data.

export type CommandStatus = 'running' | 'ok' | 'failed' | 'background' | 'noResult';
export interface ClaudeFiles { files: string[]; deleted: string[]; more: number }
export interface Command {
  id: string;
  command: string;
  description?: string;
  startedAt: number;
  endedAt?: number;
  status: CommandStatus;
  output: string;
  persistedPath?: string;
  claudeFiles?: ClaudeFiles;
}
export interface Edit { path: string; at: number } // a file Claude's own edit tools wrote
export interface CommandLog { available: boolean; commands: Command[]; edits: Edit[] } // oldest first

const TOOLS = new Set(['Bash', 'PowerShell']);
const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const MAX_EDITS = 500;
const BLOCKS = new Set(['text', 'image', 'tool_reference']);
export const MAX_COMMANDS = 50;

type Rec = Record<string, any>;

function asRecord(x: unknown): Rec | undefined {
  return x && typeof x === 'object' && !Array.isArray(x) ? (x as Rec) : undefined;
}

export function emptyLog(): CommandLog {
  return { available: true, commands: [], edits: [] };
}

export const UNAVAILABLE: CommandLog = { available: false, commands: [], edits: [] };

function textOf(content: unknown): string | undefined {
  if (content === undefined) return '';
  if (typeof content === 'string') return content;
  if (!Array.isArray(content) || !content.every(b => BLOCKS.has(asRecord(b)?.type))) return undefined;
  return content.filter(b => b.type === 'text').map(b => String(b.text ?? '')).join('\n');
}

function strings(x: unknown): string[] {
  return Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : [];
}

// Claude Code sometimes records the files a command changed; most results carry nothing.
function claudeFilesOf(diff: Rec | undefined): ClaudeFiles | undefined {
  if (!diff || diff.unavailable === true) return undefined;
  const deleted = [...new Set(strings(diff.deletedFiles))];
  const listed = Array.isArray(diff.files) ? diff.files.map((f: unknown) => asRecord(f)?.filePath) : [];
  const files = [...new Set([...strings(diff.changedFiles), ...strings(diff.createdFiles), ...strings(listed)])]
    .filter(f => !deleted.includes(f));
  if (!files.length && !deleted.length) return undefined;
  return { files, deleted, more: typeof diff.moreFiles === 'number' ? diff.moreFiles : 0 };
}

function finish(command: Command, block: Rec, record: Rec): boolean {
  const result = asRecord(record.toolUseResult);
  const failed = block.is_error === true;
  let output = textOf(block.content);
  if (output === undefined) return false;
  if (!failed && typeof result?.stdout === 'string') {
    output = [result.stdout, result.stderr].filter(s => typeof s === 'string' && s !== '').join('\n');
  }
  command.output = output;
  command.status = failed ? 'failed' : result?.backgroundTaskId ? 'background' : 'ok';
  const ended = Date.parse(record.timestamp);
  if (!Number.isNaN(ended)) command.endedAt = ended;
  if (typeof result?.persistedOutputPath === 'string') command.persistedPath = result.persistedOutputPath;
  const files = claudeFilesOf(asRecord(result?.bashEditDiff));
  if (files) command.claudeFiles = files;
  return true;
}

export function readCommands(records: unknown[], previous: CommandLog = emptyLog()): CommandLog {
  if (!previous.available) return previous;
  const commands = previous.commands.map(c => ({ ...c }));
  const byId = new Map(commands.map(c => [c.id, c]));
  const edits = [...previous.edits];
  for (const raw of records) {
    const record = asRecord(raw);
    if (!record || typeof record.type !== 'string') return UNAVAILABLE;
    if ((record.type !== 'assistant' && record.type !== 'user') || record.isSidechain === true) continue;
    const content = asRecord(record.message)?.content;
    if (typeof content !== 'string' && !Array.isArray(content)) return UNAVAILABLE;
    const blocks: unknown[] = Array.isArray(content) ? content : [];
    for (const item of blocks) {
      const block = asRecord(item);
      if (!block) return UNAVAILABLE;
      if (record.type === 'assistant' && block.type === 'tool_use' && TOOLS.has(block.name)) {
        const input = asRecord(block.input);
        const startedAt = Date.parse(record.timestamp);
        if (typeof block.id !== 'string' || typeof input?.command !== 'string' || Number.isNaN(startedAt)) return UNAVAILABLE;
        if (byId.has(block.id)) continue;
        const command: Command = {
          id: block.id,
          command: input.command,
          ...(typeof input.description === 'string' ? { description: input.description } : {}),
          startedAt,
          status: 'running',
          output: '',
        };
        commands.push(command);
        byId.set(command.id, command);
      } else if (record.type === 'assistant' && block.type === 'tool_use' && EDIT_TOOLS.has(block.name)) {
        const file = block.input?.file_path ?? block.input?.notebook_path;
        const at = Date.parse(record.timestamp);
        if (typeof file === 'string' && !Number.isNaN(at)) edits.push({ path: file, at });
      } else if (record.type === 'user' && block.type === 'tool_result') {
        const command = byId.get(block.tool_use_id);
        if (command && !finish(command, block, record)) return UNAVAILABLE;
      }
    }
    // A new prompt means the turn is over: what has no result by now never gets one.
    const prompt = record.type === 'user' && record.isMeta !== true
      && !blocks.some(b => asRecord(b)?.type === 'tool_result');
    if (prompt) for (const c of commands) if (c.status === 'running') c.status = 'noResult';
  }
  return { available: true, commands: commands.slice(-MAX_COMMANDS), edits: edits.slice(-MAX_EDITS) };
}
