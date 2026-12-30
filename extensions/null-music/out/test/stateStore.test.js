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
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const node_test_1 = require("node:test");
const fileStore_1 = require("../fileStore");
const library_1 = require("../library/library");
const sessionStore_1 = require("../playback/sessionStore");
const uri_1 = require("../uri");
/** `globalState` as VS Code really behaves (#228): after `update` has resolved, an earlier write can come back. */
class RevertingMemento {
    data = new Map();
    earlier;
    get(key) {
        return this.data.get(key);
    }
    async update(key, value) {
        this.data.set(key, value);
        const older = this.earlier;
        this.earlier = new Map(this.data);
        if (older) {
            setImmediate(() => { this.data = older; });
        }
    }
}
const settle = () => new Promise((resolve) => setImmediate(resolve));
function setup(t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'null-music-state-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const music = path.join(dir, 'music');
    fs.mkdirSync(music);
    fs.writeFileSync(path.join(music, 'a.mp3'), 'x');
    const context = { globalStorageUri: { fsPath: path.join(dir, 'storage') }, globalState: new RevertingMemento() };
    const open = () => (0, fileStore_1.openState)(context, 'null-music');
    const library = () => new library_1.Library({ state: open(), cacheFile: path.join(dir, 'cache.json'), artDir: path.join(dir, 'art'), extensions: () => ['.mp3'] });
    return { folder: (0, uri_1.pathToUri)(music), open, library };
}
(0, node_test_1.test)('likes, folders and playlists survive the session writes made right after them', async (t) => {
    const { folder, open, library } = setup(t);
    const lib = library();
    const session = new sessionStore_1.SessionStore(open());
    const save = async (positionMs) => {
        session.save({ trackIds: ['a'], index: 0, positionMs, volume: 80, shuffle: false, repeat: 'off' });
        await settle();
    };
    // Each user action is followed by its echo, which is where `globalState` drops it.
    await save(1);
    await lib.addFolder(folder);
    await settle();
    await lib.toggleLike('a');
    await settle();
    await lib.importPlaylist(path.join(os.tmpdir(), 'mix.m3u'), '#EXTM3U\na.mp3\n');
    await settle();
    await save(2);
    const stored = open();
    node_assert_1.default.deepStrictEqual(stored.get('null-music.local.folders', []), [folder]);
    node_assert_1.default.deepStrictEqual(stored.get('null-music.local.liked', []), ['a']);
    node_assert_1.default.strictEqual(stored.get('null-music.local.playlists', []).length, 1);
    node_assert_1.default.strictEqual(new sessionStore_1.SessionStore(open()).load()?.positionMs, 2);
    lib.dispose();
});
(0, node_test_1.test)('state saved by an earlier version is still there', async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'null-music-old-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const globalState = new RevertingMemento();
    await globalState.update('null-music.local.folders', ['file:///old']);
    const state = (0, fileStore_1.openState)({ globalStorageUri: { fsPath: dir }, globalState }, 'null-music');
    node_assert_1.default.deepStrictEqual(state.get('null-music.local.folders', []), ['file:///old']);
});
//# sourceMappingURL=stateStore.test.js.map