"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = require("node:assert");
const node_test_1 = require("node:test");
const lowMemory_1 = require("./lowMemory");
/** User settings as VS Code offers them; keys not in `registered` belong to no installed extension. */
function fake(user = {}, registered = lowMemory_1.LOW_MEMORY_SETTINGS.map(s => s.key)) {
    const values = new Map(Object.entries(user));
    const locked = new Set();
    let saved;
    return {
        values,
        locked,
        settings: {
            inspect: (key) => ({
                defaultValue: registered.includes(key) ? 'default' : undefined,
                globalValue: values.get(key),
            }),
            update: async (key, value) => {
                if (locked.has(key)) {
                    throw new Error('settings.json has unsaved changes');
                }
                if (value === undefined) {
                    values.delete(key);
                }
                else {
                    values.set(key, value);
                }
            },
        },
        // Through JSON, as the real store writes files.
        records: {
            get: () => saved === undefined ? undefined : JSON.parse(saved),
            save: async (record) => { saved = record && JSON.stringify(record); },
        },
    };
}
const PRIMING = 'rust-analyzer.cachePriming.enable';
const SPELL = 'cSpell.enabled';
(0, node_test_1.test)('turning on writes every setting, turning off restores what was there', async () => {
    const f = fake({ [SPELL]: true, 'editor.fontSize': 14 });
    await (0, lowMemory_1.enableLowMemory)(f.settings, f.records);
    node_assert_1.strict.equal(f.values.get(PRIMING), false);
    node_assert_1.strict.equal(f.values.get(SPELL), false);
    node_assert_1.strict.equal(f.values.size, lowMemory_1.LOW_MEMORY_SETTINGS.length + 1);
    await (0, lowMemory_1.disableLowMemory)(f.settings, f.records);
    node_assert_1.strict.deepEqual(Object.fromEntries(f.values), { [SPELL]: true, 'editor.fontSize': 14 });
    node_assert_1.strict.equal(f.records.get(), undefined);
});
(0, node_test_1.test)('turning on twice keeps the values from before the first time', async () => {
    const f = fake({ [SPELL]: true });
    await (0, lowMemory_1.enableLowMemory)(f.settings, f.records);
    await (0, lowMemory_1.enableLowMemory)(f.settings, f.records);
    await (0, lowMemory_1.disableLowMemory)(f.settings, f.records);
    node_assert_1.strict.deepEqual(Object.fromEntries(f.values), { [SPELL]: true });
});
(0, node_test_1.test)('a setting the user changed while the mode was on stays as they left it', async () => {
    const f = fake();
    await (0, lowMemory_1.enableLowMemory)(f.settings, f.records);
    f.values.set(SPELL, true);
    const { kept } = await (0, lowMemory_1.disableLowMemory)(f.settings, f.records);
    node_assert_1.strict.deepEqual(kept, [SPELL]);
    node_assert_1.strict.deepEqual(Object.fromEntries(f.values), { [SPELL]: true });
});
(0, node_test_1.test)('settings of an extension that is not installed are left out until it is', async () => {
    const registered = [SPELL];
    const f = fake({}, registered);
    await (0, lowMemory_1.enableLowMemory)(f.settings, f.records);
    node_assert_1.strict.deepEqual([...f.values.keys()], [SPELL]);
    registered.push(PRIMING);
    await (0, lowMemory_1.enableLowMemory)(f.settings, f.records);
    node_assert_1.strict.equal(f.values.get(PRIMING), false);
});
(0, node_test_1.test)('a setting that cannot be written is reported and tried again', async () => {
    const f = fake({ [SPELL]: true });
    f.locked.add(SPELL);
    node_assert_1.strict.deepEqual((await (0, lowMemory_1.enableLowMemory)(f.settings, f.records)).failed, [SPELL]);
    node_assert_1.strict.equal(f.values.get(PRIMING), false);
    f.locked.delete(SPELL);
    await (0, lowMemory_1.enableLowMemory)(f.settings, f.records);
    node_assert_1.strict.equal(f.values.get(SPELL), false);
});
(0, node_test_1.test)('a setting that cannot be restored keeps the mode on, so it can be restored later', async () => {
    const f = fake({ [SPELL]: true });
    await (0, lowMemory_1.enableLowMemory)(f.settings, f.records);
    f.locked.add(SPELL);
    node_assert_1.strict.deepEqual((await (0, lowMemory_1.disableLowMemory)(f.settings, f.records)).failed, [SPELL]);
    node_assert_1.strict.notEqual(f.records.get(), undefined);
    f.locked.delete(SPELL);
    await (0, lowMemory_1.disableLowMemory)(f.settings, f.records);
    node_assert_1.strict.deepEqual(Object.fromEntries(f.values), { [SPELL]: true });
    node_assert_1.strict.equal(f.records.get(), undefined);
});
(0, node_test_1.test)('turning off names the settings that already had the low value before', async () => {
    const f = fake({ [SPELL]: false });
    await (0, lowMemory_1.enableLowMemory)(f.settings, f.records);
    node_assert_1.strict.deepEqual((await (0, lowMemory_1.disableLowMemory)(f.settings, f.records)).unchanged, [SPELL]);
    node_assert_1.strict.deepEqual(Object.fromEntries(f.values), { [SPELL]: false });
});
//# sourceMappingURL=lowMemory.test.js.map