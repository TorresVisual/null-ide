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
const assets_1 = require("./assets");
const PNG = Buffer.from([137, 80, 78, 71]).toString('base64');
async function note(name = 'Lecture 7.md') {
    const dir = await fs_1.promises.mkdtemp(path.join(os.tmpdir(), 'assets-'));
    return { dir, notePath: path.join(dir, name) };
}
(0, node_test_1.default)('a pasted image is written beside a note whose name has spaces, and reads back', async () => {
    const { dir, notePath } = await note();
    const rel = await (0, assets_1.writeAsset)(notePath, 'image/png', PNG);
    strict_1.default.match(rel, /^Lecture 7\.assets\/image-\d+-[0-9a-f]{8}\.png$/);
    strict_1.default.equal(await (0, assets_1.readAsset)(notePath, dir, rel), PNG);
});
(0, node_test_1.default)('two images pasted at once get different files', async () => {
    const { notePath } = await note();
    const [a, b] = await Promise.all([(0, assets_1.writeAsset)(notePath, 'image/png', PNG), (0, assets_1.writeAsset)(notePath, 'image/png', PNG)]);
    strict_1.default.notEqual(a, b);
});
(0, node_test_1.default)('an existing image in a folder beside the note renders', async () => {
    const { dir, notePath } = await note('n.md');
    await fs_1.promises.mkdir(path.join(dir, 'pics'));
    await fs_1.promises.writeFile(path.join(dir, 'pics', 'a b.png'), Buffer.from(PNG, 'base64'));
    strict_1.default.equal(await (0, assets_1.readAsset)(notePath, dir, 'pics/a b.png'), PNG);
});
(0, node_test_1.default)('other types, escapes and files outside the workspace are refused', async () => {
    const { dir, notePath } = await note('n.md');
    await strict_1.default.rejects((0, assets_1.writeAsset)(notePath, 'text/html', PNG));
    await strict_1.default.rejects((0, assets_1.readAsset)(notePath, dir, '../outside.png'));
    await strict_1.default.rejects((0, assets_1.readAsset)(notePath, dir, 'missing.png'));
});
(0, node_test_1.default)('writing never removes or replaces a sidecar file', async () => {
    const { notePath } = await note('n.md');
    const first = await (0, assets_1.writeAsset)(notePath, 'image/png', PNG);
    await (0, assets_1.writeAsset)(notePath, 'image/gif', PNG);
    strict_1.default.equal(await (0, assets_1.readAsset)(notePath, path.dirname(notePath), first), PNG);
});
(0, node_test_1.default)('only image files are read, also behind an image name that is a link', async () => {
    const { dir, notePath } = await note('n.md');
    await fs_1.promises.mkdir(path.join(dir, '.git'));
    for (const name of ['.env', '.git/config', 'id_rsa', 'notes.txt', 'x.png.bak']) {
        await fs_1.promises.writeFile(path.join(dir, name), 'secret');
        await strict_1.default.rejects((0, assets_1.readAsset)(notePath, dir, name), /Not available/, name);
    }
    // A junction needs no privilege on Windows; its name passes, where it leads does not.
    await fs_1.promises.symlink(path.join(dir, '.git'), path.join(dir, 'folder.png'), 'junction');
    await strict_1.default.rejects((0, assets_1.readAsset)(notePath, dir, 'folder.png'), /Not available/);
});
(0, node_test_1.default)('every image type the editor shows is read, in any letter case', async () => {
    const { dir, notePath } = await note('n.md');
    for (const ext of ['png', 'apng', 'jpg', 'JPEG', 'jfif', 'gif', 'webp', 'bmp', 'Svg', 'avif', 'ico']) {
        await fs_1.promises.writeFile(path.join(dir, `a.${ext}`), Buffer.from(PNG, 'base64'));
        strict_1.default.equal(await (0, assets_1.readAsset)(notePath, dir, `a.${ext}`), PNG, ext);
    }
});
//# sourceMappingURL=assets.test.js.map