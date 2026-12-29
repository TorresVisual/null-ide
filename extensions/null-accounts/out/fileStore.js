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
Object.defineProperty(exports, "__esModule", { value: true });
exports.STORE_ID_KEY = void 0;
exports.fileStore = fileStore;
const node_crypto_1 = require("node:crypto");
const fs = __importStar(require("node:fs"));
const path = __importStar(require("node:path"));
/** The one value still written to `globalState`: the folder, under `root`, that holds this profile's files. */
exports.STORE_ID_KEY = 'null-accounts.storeId';
/**
 * The extension's metadata as one JSON file per key, instead of `globalState`: VS Code reverts `globalState`
 * to older copies after a write, even a write that has already resolved (#227). Every read goes to disk, so
 * another window's change shows up. `legacy` is `globalState`, where this data used to live: it answers for a
 * key that has no file yet. `root` (global storage) is shared by all VS Code profiles while `globalState` is
 * not, so each profile gets its own folder under it.
 */
function fileStore(root, legacy) {
    // Asked each time: two windows starting together may both pick an id, and both must settle on the one that stays.
    // Writing it once is safe, because there is no earlier write of it to be reverted to.
    const folder = () => {
        let id = legacy.get(exports.STORE_ID_KEY);
        if (!id) {
            id = (0, node_crypto_1.randomUUID)();
            void legacy.update(exports.STORE_ID_KEY, id);
        }
        return path.join(root, id);
    };
    const fileOf = (key) => path.join(folder(), `${key}.json`);
    return {
        get(key) {
            const stored = read(fileOf(key));
            return stored ? stored.value : legacy.get(key);
        },
        // Synchronous, so within one window a caller's read-then-write can't be split by another one. Two windows
        // writing the same key at the same moment still keep only the later write.
        async update(key, value) {
            const file = fileOf(key);
            read(file); // throws on a damaged file, which is the user's to repair: never written over
            fs.mkdirSync(path.dirname(file), { recursive: true });
            // Flushed to disk, then renamed over the target: a reader, or a start after a power cut, never sees half a file.
            const temp = `${file}.${process.pid}.tmp`;
            try {
                fs.writeFileSync(temp, JSON.stringify({ value }), { flush: true });
                replace(temp, file);
            }
            finally {
                fs.rmSync(temp, { force: true });
            }
        },
        damagedFiles() {
            const dir = folder();
            let names;
            try {
                names = fs.readdirSync(dir);
            }
            catch (err) {
                if (err.code === 'ENOENT') {
                    return [];
                }
                return [dir];
            }
            return names.filter(n => n.endsWith('.json')).map(n => path.join(dir, n)).filter(file => {
                try {
                    read(file);
                    return false;
                }
                catch {
                    return true;
                }
            });
        },
    };
}
/** What a key's file holds; `undefined` if there is no file. Throws on one that can't be read or parsed. */
function read(file) {
    let text;
    try {
        text = fs.readFileSync(file, 'utf8');
    }
    catch (err) {
        if (err.code === 'ENOENT') {
            return undefined;
        }
        throw err;
    }
    // A cleared key is `{}`: the file has to stay, or the old value would answer again.
    return { value: JSON.parse(text).value };
}
const LOCKED = new Set(['EPERM', 'EACCES', 'EBUSY']);
/** `renameSync`, waiting out the moment in which Windows refuses because the target is open elsewhere. */
function replace(from, to) {
    for (let attempt = 1;; attempt++) {
        try {
            fs.renameSync(from, to);
            return;
        }
        catch (err) {
            if (attempt === 10 || !LOCKED.has(err.code ?? '')) {
                throw err;
            }
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
        }
    }
}
//# sourceMappingURL=fileStore.js.map