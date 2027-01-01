'use strict';

/** Low-Memory Mode (#30): a fixed list of user settings, and what to put back when it is turned off. */

export interface LowMemorySetting {
  key: string;
  value: unknown;
  label: string;
  /** What the user gives up. */
  cost: string;
}

// Each one saved memory when measured; the figures are in docs/low-memory.md.
export const LOW_MEMORY_SETTINGS: readonly LowMemorySetting[] = [
  { key: 'rust-analyzer.procMacro.enable', value: false, label: 'Rust: macro expansion off', cost: 'No completion for code that macros generate; it may be flagged as unknown.' },
  { key: 'rust-analyzer.cargo.buildScripts.enable', value: false, label: 'Rust: build scripts off', cost: 'Code that build.rs generates is not analysed.' },
  { key: 'rust-analyzer.cachePriming.enable', value: false, label: 'Rust: no warm-up when a project opens', cost: 'The first completions and searches are slower.' },
  { key: 'js/ts.tsserver.useSyntaxServer', value: 'never', label: 'JavaScript/TypeScript: one server instead of two', cost: 'Slower answers while a project loads.' },
  { key: 'js/ts.tsserver.automaticTypeAcquisition.enabled', value: false, label: 'JavaScript: no type downloads', cost: 'Less completion for packages without bundled types.' },
  { key: 'cSpell.enabled', value: false, label: 'Spell checker off', cost: 'Typos are not underlined.' },
];

/** Per setting the mode wrote: what it wrote, and the user value before that (absent: none). */
export type LowMemoryRecord = Record<string, { applied: unknown; previous?: unknown }>;

export interface Settings {
  inspect(key: string): { defaultValue?: unknown; globalValue?: unknown } | undefined;
  update(key: string, value: unknown): PromiseLike<void>;
}

/** The mode is on while there is a record. */
export interface Records {
  get(): LowMemoryRecord | undefined;
  save(record: LowMemoryRecord | undefined): PromiseLike<void>;
}

/** Turns the mode on. A second call writes only what is not written yet, and keeps the first `previous`. */
export async function enableLowMemory(settings: Settings, records: Records): Promise<{ failed: string[] }> {
  const record: LowMemoryRecord = records.get() ?? {};
  const failed: string[] = [];
  await records.save(record);
  for (const { key, value } of LOW_MEMORY_SETTINGS) {
    const current = settings.inspect(key);
    // No default: no installed extension contributes it, and VS Code refuses the write.
    if (record[key] || current?.defaultValue === undefined) { continue; }
    record[key] = { applied: value, previous: current.globalValue };
    // Recorded before it is written, so a run that dies in between can still be undone.
    await records.save(record);
    try {
      await settings.update(key, value);
    } catch {
      delete record[key];
      await records.save(record);
      failed.push(key);
    }
  }
  return { failed };
}

/**
 * Turns the mode off. A setting the user changed meanwhile is theirs and stays (`kept`). One that already had the
 * mode's value before it was turned on stays too (`unchanged`): it may have arrived through settings sync or
 * another profile, which have no record of the value before.
 */
export async function disableLowMemory(settings: Settings, records: Records): Promise<{ kept: string[]; failed: string[]; unchanged: string[] }> {
  const record = records.get() ?? {};
  const kept: string[] = [];
  const failed: string[] = [];
  const unchanged: string[] = [];
  for (const [key, { applied, previous }] of Object.entries(record)) {
    const current = settings.inspect(key)?.globalValue;
    if (current !== applied) {
      if (current !== previous) { kept.push(key); }
    } else if (previous === applied) {
      unchanged.push(key);
    } else {
      try {
        await settings.update(key, previous);
      } catch {
        failed.push(key);
        continue;
      }
    }
    delete record[key];
  }
  await records.save(failed.length ? record : undefined);
  return { kept, failed, unchanged };
}
