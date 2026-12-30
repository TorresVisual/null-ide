'use strict';
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = __importDefault(require("node:assert"));
const fs = __importStar(require("node:fs"));
const os = __importStar(require("node:os"));
const path = __importStar(require("node:path"));
const node_test_1 = require("node:test");
const fileStore_1 = require("./fileStore");
const testFakes_1 = require("./testFakes");
const ID_KEY = 'null-accounts.storeId';
function tempDir(t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'null-accounts-store-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    return path.join(dir, 'not-created-yet');
}
/** Where a profile's files are. */
const folderOf = (root, meta) => path.join(root, meta.data.get(ID_KEY));
/** `globalState` as VS Code really behaves: some time after `update` has resolved, an earlier write can come back. */
class RevertingMemento extends testFakes_1.FakeMeta {
    earlier;
    async update(key, value) {
        await super.update(key, value);
        const older = this.earlier;
        this.earlier = new Map(this.data);
        if (older) {
            setImmediate(() => { this.data = older; });
        }
    }
}
(0, node_test_1.test)('fileStore keeps every one of many quick writes', async (t) => {
    const store = (0, fileStore_1.fileStore)(tempDir(t), new RevertingMemento(), ID_KEY);
    for (let i = 0; i < 20; i++) {
        await store.update(`k${i}`, i);
        await new Promise(resolve => setImmediate(resolve));
    }
    node_assert_1.default.deepStrictEqual(Array.from({ length: 20 }, (_, i) => store.get(`k${i}`)), Array.from({ length: 20 }, (_, i) => i));
});
(0, node_test_1.test)('fileStore shows what another window wrote', async (t) => {
    const dir = tempDir(t);
    const profile = new testFakes_1.FakeMeta(); // two windows of one profile see the same globalState
    const here = (0, fileStore_1.fileStore)(dir, profile, ID_KEY);
    const there = (0, fileStore_1.fileStore)(dir, profile, ID_KEY);
    await here.update('a', { n: 1 });
    node_assert_1.default.deepStrictEqual(there.get('a'), { n: 1 });
    await there.update('a', { n: 2 });
    node_assert_1.default.deepStrictEqual(here.get('a'), { n: 2 });
});
(0, node_test_1.test)('fileStore reads what globalState held until the key is first written, and never writes there', async (t) => {
    const old = new testFakes_1.FakeMeta();
    old.data.set('accounts', ['from before']);
    old.data.set('default', 'id-1');
    const store = (0, fileStore_1.fileStore)(tempDir(t), old, ID_KEY);
    node_assert_1.default.deepStrictEqual(store.get('accounts'), ['from before']);
    await store.update('accounts', []);
    await store.update('default', undefined);
    node_assert_1.default.deepStrictEqual(store.get('accounts'), []);
    node_assert_1.default.strictEqual(store.get('default'), undefined, 'a cleared key must not come back from globalState');
    node_assert_1.default.deepStrictEqual(old.data.get('accounts'), ['from before']);
    node_assert_1.default.strictEqual(old.data.get('default'), 'id-1');
});
(0, node_test_1.test)('fileStore: an unreadable file is an error, not an empty value that the next write would save', async (t) => {
    const dir = tempDir(t);
    const meta = new testFakes_1.FakeMeta();
    const store = (0, fileStore_1.fileStore)(dir, meta, ID_KEY);
    await store.update('accounts', ['kept']);
    fs.writeFileSync(path.join(folderOf(dir, meta), 'accounts.json'), '{"value": [');
    node_assert_1.default.throws(() => store.get('accounts'), SyntaxError);
});
(0, node_test_1.test)('fileStore: a failed write rejects and leaves no partial file behind', async (t) => {
    const dir = tempDir(t);
    const meta = new testFakes_1.FakeMeta();
    const store = (0, fileStore_1.fileStore)(dir, meta, ID_KEY);
    store.get('accounts'); // picks the profile's folder
    const folder = folderOf(dir, meta);
    fs.mkdirSync(folder, { recursive: true });
    const nodeFs = require('node:fs');
    t.mock.method(nodeFs, 'renameSync', () => { throw Object.assign(new Error('full'), { code: 'ENOSPC' }); });
    await node_assert_1.default.rejects(Promise.resolve(store.update('accounts', [])));
    node_assert_1.default.deepStrictEqual(fs.readdirSync(folder), []);
});
(0, node_test_1.test)('fileStore keeps profiles apart: they share the storage folder but not globalState', async (t) => {
    const root = tempDir(t);
    const work = new testFakes_1.FakeMeta();
    const home = new testFakes_1.FakeMeta();
    home.data.set('accounts', ['home, from before']);
    await (0, fileStore_1.fileStore)(root, work, ID_KEY).update('accounts', ['work']);
    node_assert_1.default.deepStrictEqual((0, fileStore_1.fileStore)(root, home, ID_KEY).get('accounts'), ['home, from before']);
    node_assert_1.default.deepStrictEqual((0, fileStore_1.fileStore)(root, work, ID_KEY).get('accounts'), ['work'], 'the same profile finds its files again');
});
(0, node_test_1.test)('fileStore retries a rename that Windows refuses while another process has the file open', async (t) => {
    const store = (0, fileStore_1.fileStore)(tempDir(t), new testFakes_1.FakeMeta(), ID_KEY);
    const nodeFs = require('node:fs');
    const rename = nodeFs.renameSync;
    let refusals = 3;
    t.mock.method(nodeFs, 'renameSync', (from, to) => {
        if (refusals-- > 0) {
            throw Object.assign(new Error('locked'), { code: 'EPERM' });
        }
        rename(from, to);
    });
    await store.update('accounts', ['saved']);
    node_assert_1.default.deepStrictEqual(store.get('accounts'), ['saved']);
});
(0, node_test_1.test)('fileStore names a damaged file and refuses to write over it', async (t) => {
    const dir = tempDir(t);
    const meta = new testFakes_1.FakeMeta();
    const store = (0, fileStore_1.fileStore)(dir, meta, ID_KEY);
    await store.update('accounts', ['kept']);
    await store.update('bindings', { a: 'b' });
    const file = path.join(folderOf(dir, meta), 'accounts.json');
    fs.writeFileSync(file, '{"value": [');
    node_assert_1.default.deepStrictEqual(store.damagedFiles(), [file]);
    await node_assert_1.default.rejects(Promise.resolve(store.update('accounts', [])), SyntaxError);
    node_assert_1.default.strictEqual(fs.readFileSync(file, 'utf8'), '{"value": [');
});
(0, node_test_1.test)('fileStore has no damaged files before anything was written', t => {
    node_assert_1.default.deepStrictEqual((0, fileStore_1.fileStore)(tempDir(t), new testFakes_1.FakeMeta(), ID_KEY).damagedFiles(), []);
});
(0, node_test_1.test)('fileStore keeps a key that is not a legal file name', async (t) => {
    const dir = tempDir(t);
    const meta = new testFakes_1.FakeMeta();
    const store = (0, fileStore_1.fileStore)(dir, meta, ID_KEY);
    await store.update('cache:owner/repo', 1);
    node_assert_1.default.strictEqual(store.get('cache:owner/repo'), 1);
    node_assert_1.default.deepStrictEqual(fs.readdirSync(folderOf(dir, meta)), ['cache%3Aowner%2Frepo.json']);
});
(0, node_test_1.test)('fileStore answers with the default for a key that has no value', async (t) => {
    const store = (0, fileStore_1.fileStore)(tempDir(t), new testFakes_1.FakeMeta(), ID_KEY);
    node_assert_1.default.strictEqual(store.get('n', 7), 7);
    await store.update('n', 0);
    node_assert_1.default.strictEqual(store.get('n', 7), 0);
});
(0, node_test_1.test)('openState reads a damaged file as no value, and keeps a copy when the key is written again', async (t) => {
    const meta = new testFakes_1.FakeMeta();
    const dir = tempDir(t);
    const state = (0, fileStore_1.openState)({ globalStorageUri: { fsPath: dir }, globalState: meta }, 'null-accounts');
    await state.update('liked', ['a']);
    const file = path.join(folderOf(dir, meta), 'liked.json');
    for (const damage of ['{"value": [', 'null']) {
        fs.writeFileSync(file, damage);
        node_assert_1.default.deepStrictEqual(state.get('liked', []), []);
        node_assert_1.default.strictEqual(fs.readFileSync(file, 'utf8'), damage, 'reading changes nothing');
        await state.update('liked', ['b']);
        node_assert_1.default.deepStrictEqual(state.get('liked', []), ['b']);
        node_assert_1.default.strictEqual(fs.readFileSync(`${file}.damaged`, 'utf8'), damage);
    }
});
//# sourceMappingURL=fileStore.test.js.map