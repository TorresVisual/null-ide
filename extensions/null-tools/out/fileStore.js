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
exports.openState = openState;
exports.fileStore = fileStore;
// Copied byte for byte into every extension that keeps state (scripts/state-store.test.mjs checks it): change all.
const node_crypto_1 = require("node:crypto");
const fs = __importStar(require("node:fs"));
const path = __importStar(require("node:path"));
/**
 * The state of an extension that can carry on without what a damaged file held: such a key reads as having no
 * value, and the next write of it first renames the file to `<name>.damaged`.
 */
function openState(context, extension) {
    const files = fileStore(context.globalStorageUri.fsPath, context.globalState, `${extension}.storeId`);
    return {
        get(key, fallback) {
            try {
                return files.get(key, fallback);
            }
            catch (err) {
                if (!(err instanceof SyntaxError)) {
                    throw err;
                }
                return fallback;
            }
        },
        async update(key, value) {
            try {
                await files.update(key, value);
            }
            catch (err) {
                if (!(err instanceof SyntaxError)) {
                    throw err;
                }
                files.setAside(key);
                await files.update(key, value);
            }
        },
    };
}
/**
 * State as one JSON file per key, instead of `globalState`: VS Code reverts `globalState` to older copies after
 * a write, even a write that has already resolved (#227, #228). Every read goes to disk, so another window's
 * change shows up. `legacy` is `globalState`, where this data used to live: it answers for a key that has no
 * file yet. `root` (global storage) is shared by all VS Code profiles while `globalState` is not, so each
 * profile gets its own folder under it, named by the one value still written to `globalState`, `storeIdKey`.
 */
function fileStore(root, legacy, storeIdKey) {
    // Asked each time: two windows starting together may both pick an id, and both must settle on the one that stays.
    // Writing it once is safe, because there is no earlier write of it to be reverted to.
    const folder = () => {
        let id = legacy.get(storeIdKey);
        if (!id) {
            id = (0, node_crypto_1.randomUUID)();
            void legacy.update(storeIdKey, id);
        }
        return path.join(root, id);
    };
    const fileOf = (key) => path.join(folder(), `${encodeURIComponent(key)}.json`);
    return {
        get(key, fallback) {
            const stored = read(fileOf(key));
            const value = stored ? stored.value : legacy.get(key);
            return (value === undefined ? fallback : value);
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
        setAside(key) {
            replace(fileOf(key), `${fileOf(key)}.damaged`);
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
    const parsed = JSON.parse(text);
    if (typeof parsed !== 'object' || parsed === null) {
        throw new SyntaxError(`${file} holds no state`);
    }
    return { value: parsed.value };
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