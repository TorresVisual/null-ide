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
const os_1 = require("os");
const path = __importStar(require("path"));
const paths_1 = require("./paths");
// <base>/ws is the workspace, <base>/outside and <base>/ws-other are not part of it.
function fixture(t) {
    const base = fs_1.realpathSync.native((0, fs_1.mkdtempSync)(path.join((0, os_1.tmpdir)(), 'null-notes-paths-')));
    t.after(() => (0, fs_1.rmSync)(base, { recursive: true, force: true }));
    const at = (...parts) => path.join(base, ...parts);
    for (const dir of ['ws/docs/Note.assets', 'ws/img', 'ws/.git/hooks', 'ws-other', 'outside']) {
        (0, fs_1.mkdirSync)(at(dir), { recursive: true });
    }
    for (const file of ['ws/docs/Note.md', 'ws/docs/Note.assets/a.png', 'ws/img/logo.png', 'ws-other/x.md', 'outside/secret.txt']) {
        (0, fs_1.writeFileSync)(at(file), 'x');
    }
    // A junction needs no special rights on Windows; elsewhere the type is ignored.
    const link = (target, from) => (0, fs_1.symlinkSync)(at(target), at(from), 'junction');
    return { at, link, root: at('ws'), note: at('ws', 'docs', 'Note.md') };
}
(0, node_test_1.default)('a file in the workspace is readable, relative to the note or absolute', async (t) => {
    const { at, root, note } = fixture(t);
    strict_1.default.equal(await (0, paths_1.readablePath)('Note.assets/a.png', note, root), at('ws/docs/Note.assets/a.png'));
    strict_1.default.equal(await (0, paths_1.readablePath)('../img/logo.png', note, root), at('ws/img/logo.png'));
    strict_1.default.equal(await (0, paths_1.readablePath)(at('ws/img/logo.png'), note, root), at('ws/img/logo.png'));
});
(0, node_test_1.default)('a file outside the workspace is not readable', async (t) => {
    const { at, root, note } = fixture(t);
    // Elsewhere than Windows, a backslash is an ordinary character in a file name.
    const windows = process.platform === 'win32'
        ? ['..\\..\\outside\\secret.txt', '\\\\server\\share\\secret.txt']
        : [];
    for (const candidate of [
        ...windows,
        '../../outside/secret.txt',
        'Note.assets/../../../outside/secret.txt',
        at('outside/secret.txt'),
        // A sibling whose name starts like the workspace's.
        at('ws-other/x.md'),
        '../../ws-other/x.md',
        at('ws') + '/../outside/secret.txt',
        '//server/share/secret.txt',
        '',
        'a\0b',
    ])
        strict_1.default.equal(await (0, paths_1.readablePath)(candidate, note, root), undefined, JSON.stringify(candidate));
});
(0, node_test_1.default)('a link leading out of the workspace is not followed', async (t) => {
    const { root, note, link } = fixture(t);
    link('outside', 'ws/docs/escape');
    link('outside/not-there', 'ws/docs/dangling');
    strict_1.default.equal(await (0, paths_1.readablePath)('escape/secret.txt', note, root), undefined);
    strict_1.default.equal(await (0, paths_1.readablePath)('escape/new.txt', note, root), undefined);
    strict_1.default.equal(await (0, paths_1.readablePath)('dangling/new.txt', note, root), undefined);
    strict_1.default.equal(await (0, paths_1.readablePath)('dangling', note, root), undefined);
});
(0, node_test_1.default)('a link staying inside the workspace is followed', async (t) => {
    const { at, root, note, link } = fixture(t);
    link('ws/img', 'ws/docs/pictures');
    strict_1.default.equal(await (0, paths_1.readablePath)('pictures/logo.png', note, root), at('ws/img/logo.png'));
});
(0, node_test_1.default)('the note and files in its sidecar folders are writable', async (t) => {
    const { at, note } = fixture(t);
    strict_1.default.equal(await (0, paths_1.writablePath)(note, note), at('ws/docs/Note.md'));
    strict_1.default.equal(await (0, paths_1.writablePath)('Note.assets/a.png', note), at('ws/docs/Note.assets/a.png'));
    // Neither the folder nor the file has to exist yet.
    for (const folder of ['Note.ink', 'Note.pdf', 'Note.diagrams']) {
        strict_1.default.equal(await (0, paths_1.writablePath)(`${folder}/new/file.svg`, note), at('ws/docs', folder, 'new/file.svg'));
        strict_1.default.equal(await (0, paths_1.writablePath)(at('ws/docs', folder, 'x'), note), at('ws/docs', folder, 'x'));
    }
});
(0, node_test_1.default)('nothing else is writable', async (t) => {
    const { at, note } = fixture(t);
    for (const candidate of [
        'Other.md',
        'Note.md.bak',
        'Note.assets',
        'Note.pdf',
        'Other.assets/a.png',
        'Note.assets-old/a.png',
        'Note.other/a.png',
        'sub/Note.assets/a.png',
        'Note.assets/../Other.md',
        'Note.assets/../../.git/hooks/pre-commit',
        '../img/logo.png',
        at('ws/.git/hooks/pre-commit'),
        at('outside/secret.txt'),
        '//server/share/Note.assets/a.png',
        '',
        'Note.assets/a\0b',
    ])
        strict_1.default.equal(await (0, paths_1.writablePath)(candidate, note), undefined, JSON.stringify(candidate));
});
// A repository can commit links, so a sidecar folder may point anywhere.
(0, node_test_1.default)('a sidecar folder that is a link is not writable, even to inside the workspace', async (t) => {
    const { note, link } = fixture(t);
    link('ws/.git/hooks', 'ws/docs/Note.diagrams');
    link('outside/not-there', 'ws/docs/Note.ink');
    strict_1.default.equal(await (0, paths_1.writablePath)('Note.diagrams/pre-commit', note), undefined);
    strict_1.default.equal(await (0, paths_1.writablePath)('Note.ink/stroke.svg', note), undefined);
});
(0, node_test_1.default)('a link inside a sidecar folder does not lead writes out of it', async (t) => {
    const { note, link } = fixture(t);
    link('ws/.git/hooks', 'ws/docs/Note.assets/hooks');
    strict_1.default.equal(await (0, paths_1.writablePath)('Note.assets/hooks/pre-commit', note), undefined);
});
(0, node_test_1.default)('a note reached through a linked folder keeps its sidecar folders', async (t) => {
    const { at, link } = fixture(t);
    link('ws/docs', 'ws/linked');
    const note = at('ws/linked/Note.md');
    strict_1.default.equal(await (0, paths_1.writablePath)('Note.assets/a.png', note), at('ws/docs/Note.assets/a.png'));
});
// JavaScript lower-cases the Kelvin sign to "k"; NTFS keeps such names apart.
(0, node_test_1.default)('a name that differs from the note or workspace only to JavaScript is another one', async (t) => {
    const { at, link } = fixture(t);
    for (const dir of ['Work', 'Wor\u212A', 'Work/Task.assets', 'Work/Tas\u212A.assets'])
        (0, fs_1.mkdirSync)(at(dir), { recursive: true });
    for (const file of ['Work/Task.md', 'Wor\u212A/x.md'])
        (0, fs_1.writeFileSync)(at(file), 'x');
    const note = at('Work', 'Task.md');
    strict_1.default.equal(await (0, paths_1.readablePath)(at('Wor\u212A', 'x.md'), note, at('Work')), undefined);
    strict_1.default.equal(await (0, paths_1.writablePath)('Tas\u212A.md', note), undefined);
    strict_1.default.equal(await (0, paths_1.writablePath)('Tas\u212A.assets/a', note), undefined);
    link('outside', 'Work/Tas\u212A.md');
    strict_1.default.equal(await (0, paths_1.writablePath)('Tas\u212A.md', note), undefined);
});
const onWindows = { skip: process.platform !== 'win32' };
(0, node_test_1.default)('Windows paths in another letter case lead to the file on disk', onWindows, async (t) => {
    const { at, root, note } = fixture(t);
    const drive = (p) => p[0].toLowerCase() + p.slice(1);
    strict_1.default.equal(await (0, paths_1.readablePath)('NOTE.ASSETS/A.PNG', note, root), at('ws/docs/Note.assets/a.png'));
    strict_1.default.equal(await (0, paths_1.readablePath)('Note.assets/a.png', drive(note), drive(root)), at('ws/docs/Note.assets/a.png'));
    strict_1.default.equal(await (0, paths_1.writablePath)('note.assets/a.png', note), at('ws/docs/Note.assets/a.png'));
    strict_1.default.equal(await (0, paths_1.writablePath)('NOTE.md', drive(note)), at('ws/docs/Note.md'));
});
// Resolving such a link would contact the server it names, which receives the user's credentials.
(0, node_test_1.default)('a link to a network share is refused without being resolved', onWindows, async (t) => {
    const { at, root, note } = fixture(t);
    (0, fs_1.mkdirSync)(at('ws/docs/Note.assets/in'), { recursive: true });
    try {
        (0, fs_1.symlinkSync)('\\\\null-notes.invalid\\share', at('ws/docs/to-share'), 'dir');
        (0, fs_1.symlinkSync)(at('ws/docs/to-share'), at('ws/docs/Note.assets/in/via'), 'dir');
    }
    catch {
        return t.skip('creating symbolic links needs Developer Mode');
    }
    const realpath = t.mock.method(fs_1.promises, 'realpath');
    strict_1.default.equal(await (0, paths_1.readablePath)('to-share/a.png', note, root), undefined);
    strict_1.default.equal(await (0, paths_1.readablePath)('Note.assets/in/via/a.png', note, root), undefined);
    strict_1.default.equal(await (0, paths_1.writablePath)('Note.assets/in/via/a.png', note), undefined);
    strict_1.default.deepEqual(realpath.mock.calls.map(call => String(call.arguments[0])).filter(p => /to-share|via/.test(p)), []);
});
(0, node_test_1.default)('a note on a drive that is gone reaches nothing', { ...onWindows, timeout: 5000 }, async () => {
    const letter = [...'QRSTUVWXYZ'].find(l => !(0, fs_1.existsSync)(`${l}:\\`));
    const note = `${letter}:\\gone\\Note.md`;
    strict_1.default.equal(await (0, paths_1.writablePath)('Note.assets/a.png', note), undefined);
    strict_1.default.equal(await (0, paths_1.readablePath)('a.png', note, `${letter}:\\gone`), undefined);
});
// #183: hostile names a note could hand to the bridge, none of which may reach a file.
(0, node_test_1.default)('traversal tricks reach neither a read nor a write outside what is allowed', async (t) => {
    const { at, root, note } = fixture(t);
    const outside = at('outside/secret.txt');
    for (const candidate of [
        '../../outside/secret.txt', '..\\..\\outside\\secret.txt', 'Note.assets/../../../outside/secret.txt',
        'Note.assets/..\\..\\..\\outside\\secret.txt', '%2e%2e/%2e%2e/outside/secret.txt', `file:///${outside.replace(/\\/g, '/')}`,
        outside, 'Note.assets/a.png\0../../../outside/secret.txt', '\\\\localhost\\c$\\Windows\\win.ini', '//localhost/c$/x', '',
    ]) {
        const read = await (0, paths_1.readablePath)(candidate, note, root);
        strict_1.default.ok(read === undefined || read.startsWith(root), `read ${JSON.stringify(candidate)} -> ${read}`);
        strict_1.default.notEqual(read, outside);
        strict_1.default.equal(await (0, paths_1.writablePath)(candidate, note), undefined, `write ${JSON.stringify(candidate)}`);
    }
});
//# sourceMappingURL=paths.test.js.map