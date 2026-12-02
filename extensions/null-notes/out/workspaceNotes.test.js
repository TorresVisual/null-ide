"use strict";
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
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const fs_1 = require("fs");
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const workspaceNotes_1 = require("./workspaceNotes");
async function workspace() {
    const dir = await fs_1.promises.realpath(await fs_1.promises.mkdtemp(path.join(os.tmpdir(), 'wsn-')));
    await fs_1.promises.mkdir(path.join(dir, 'sub'));
    await fs_1.promises.mkdir(path.join(dir, 'node_modules'));
    await fs_1.promises.mkdir(path.join(dir, '.git'));
    await fs_1.promises.writeFile(path.join(dir, 'A.md'), 'a');
    await fs_1.promises.writeFile(path.join(dir, 'sub', 'B.md'), 'b');
    await fs_1.promises.writeFile(path.join(dir, 'Board.base'), '');
    await fs_1.promises.writeFile(path.join(dir, 'Map.canvas'), '');
    await fs_1.promises.writeFile(path.join(dir, 'main.cpp'), 'int main() {}');
    await fs_1.promises.writeFile(path.join(dir, 'node_modules', 'X.md'), 'x');
    await fs_1.promises.writeFile(path.join(dir, '.git', 'Y.md'), 'y');
    return dir;
}
(0, node_test_1.default)('the list holds notes and bases, and skips dependency and hidden folders', async () => {
    const dir = await workspace();
    const { notes, canvases } = await (0, workspaceNotes_1.listWorkspace)(dir);
    strict_1.default.deepEqual(notes.map(n => [n.title, n.path]).sort(), [
        ['A', path.join(dir, 'A.md')],
        ['B', path.join(dir, 'sub', 'B.md')],
    ]);
    strict_1.default.equal(notes[0].workspace, dir);
    strict_1.default.deepEqual(canvases.sort(), [path.join(dir, 'Board.base'), path.join(dir, 'Map.canvas')]);
});
(0, node_test_1.default)('an embedded note is read, but not a file outside the workspace or a non-note', async () => {
    const dir = await workspace();
    const note = path.join(dir, 'A.md');
    strict_1.default.equal(await (0, workspaceNotes_1.readNote)(note, dir, path.join(dir, 'sub', 'B.md')), 'b');
    await strict_1.default.rejects((0, workspaceNotes_1.readNote)(note, dir, path.join(dir, 'main.cpp')));
    await strict_1.default.rejects((0, workspaceNotes_1.readNote)(note, dir, path.join(os.tmpdir(), 'elsewhere.md')));
});
(0, node_test_1.default)('a code link is ok when the file exists in the workspace, missing otherwise', async () => {
    const dir = await workspace();
    const out = await (0, workspaceNotes_1.codeStatuses)(dir, path.join(dir, 'A.md'), [
        { target: 'main.cpp', line: 1 },
        { target: 'nope.cpp', line: null },
        { target: '../outside.cpp', line: null },
        { target: 'sub', line: null },
    ]);
    strict_1.default.deepEqual(out, ['ok', 'missing', 'missing', 'missing']);
});
(0, node_test_1.default)('only a file inside the workspace opens; a note kind also needs a note extension', async () => {
    const dir = await workspace();
    const note = path.join(dir, 'A.md');
    strict_1.default.equal(await (0, workspaceNotes_1.openablePath)('code', 'main.cpp', note, dir), path.join(dir, 'main.cpp'));
    strict_1.default.equal(await (0, workspaceNotes_1.openablePath)('note', path.join(dir, 'sub', 'B.md'), note, dir), path.join(dir, 'sub', 'B.md'));
    strict_1.default.equal(await (0, workspaceNotes_1.openablePath)('note', path.join(dir, 'main.cpp'), note, dir), undefined);
    strict_1.default.equal(await (0, workspaceNotes_1.openablePath)('code', '../x.cpp', note, dir), undefined);
});
//# sourceMappingURL=workspaceNotes.test.js.map