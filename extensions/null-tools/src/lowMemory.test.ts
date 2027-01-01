import { strict as assert } from 'node:assert';
import { test } from 'node:test';

import { LOW_MEMORY_SETTINGS, LowMemoryRecord, disableLowMemory, enableLowMemory } from './lowMemory';

/** User settings as VS Code offers them; keys not in `registered` belong to no installed extension. */
function fake(user: Record<string, unknown> = {}, registered = LOW_MEMORY_SETTINGS.map(s => s.key)) {
  const values = new Map(Object.entries(user));
  const locked = new Set<string>();
  let saved: string | undefined;
  return {
    values,
    locked,
    settings: {
      inspect: (key: string) => ({
        defaultValue: registered.includes(key) ? 'default' : undefined,
        globalValue: values.get(key),
      }),
      update: async (key: string, value: unknown) => {
        if (locked.has(key)) { throw new Error('settings.json has unsaved changes'); }
        if (value === undefined) { values.delete(key); } else { values.set(key, value); }
      },
    },
    // Through JSON, as the real store writes files.
    records: {
      get: () => saved === undefined ? undefined : JSON.parse(saved) as LowMemoryRecord,
      save: async (record: LowMemoryRecord | undefined) => { saved = record && JSON.stringify(record); },
    },
  };
}

const PRIMING = 'rust-analyzer.cachePriming.enable';
const SPELL = 'cSpell.enabled';

test('turning on writes every setting, turning off restores what was there', async () => {
  const f = fake({ [SPELL]: true, 'editor.fontSize': 14 });

  await enableLowMemory(f.settings, f.records);
  assert.equal(f.values.get(PRIMING), false);
  assert.equal(f.values.get(SPELL), false);
  assert.equal(f.values.size, LOW_MEMORY_SETTINGS.length + 1);

  await disableLowMemory(f.settings, f.records);
  assert.deepEqual(Object.fromEntries(f.values), { [SPELL]: true, 'editor.fontSize': 14 });
  assert.equal(f.records.get(), undefined);
});

test('turning on twice keeps the values from before the first time', async () => {
  const f = fake({ [SPELL]: true });
  await enableLowMemory(f.settings, f.records);
  await enableLowMemory(f.settings, f.records);
  await disableLowMemory(f.settings, f.records);
  assert.deepEqual(Object.fromEntries(f.values), { [SPELL]: true });
});

test('a setting the user changed while the mode was on stays as they left it', async () => {
  const f = fake();
  await enableLowMemory(f.settings, f.records);
  f.values.set(SPELL, true);
  const { kept } = await disableLowMemory(f.settings, f.records);
  assert.deepEqual(kept, [SPELL]);
  assert.deepEqual(Object.fromEntries(f.values), { [SPELL]: true });
});

test('settings of an extension that is not installed are left out until it is', async () => {
  const registered = [SPELL];
  const f = fake({}, registered);
  await enableLowMemory(f.settings, f.records);
  assert.deepEqual([...f.values.keys()], [SPELL]);

  registered.push(PRIMING);
  await enableLowMemory(f.settings, f.records);
  assert.equal(f.values.get(PRIMING), false);
});

test('a setting that cannot be written is reported and tried again', async () => {
  const f = fake({ [SPELL]: true });
  f.locked.add(SPELL);
  assert.deepEqual((await enableLowMemory(f.settings, f.records)).failed, [SPELL]);
  assert.equal(f.values.get(PRIMING), false);

  f.locked.delete(SPELL);
  await enableLowMemory(f.settings, f.records);
  assert.equal(f.values.get(SPELL), false);
});

test('a setting that cannot be restored keeps the mode on, so it can be restored later', async () => {
  const f = fake({ [SPELL]: true });
  await enableLowMemory(f.settings, f.records);
  f.locked.add(SPELL);
  assert.deepEqual((await disableLowMemory(f.settings, f.records)).failed, [SPELL]);
  assert.notEqual(f.records.get(), undefined);

  f.locked.delete(SPELL);
  await disableLowMemory(f.settings, f.records);
  assert.deepEqual(Object.fromEntries(f.values), { [SPELL]: true });
  assert.equal(f.records.get(), undefined);
});

test('turning off names the settings that already had the low value before', async () => {
  const f = fake({ [SPELL]: false });
  await enableLowMemory(f.settings, f.records);
  assert.deepEqual((await disableLowMemory(f.settings, f.records)).unchanged, [SPELL]);
  assert.deepEqual(Object.fromEntries(f.values), { [SPELL]: false });
});
