"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_os_1 = require("node:os");
const node_path_1 = require("node:path");
const launch_1 = require("./launch");
const dir = (0, node_fs_1.mkdtempSync)((0, node_path_1.join)((0, node_os_1.tmpdir)(), 'null-blender-launch-'));
node_test_1.default.after(() => (0, node_fs_1.rmSync)(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
const never = () => strict_1.default.fail('the system default must not be used');
async function waitFor(file) {
    for (let i = 0; i < 200; i++) {
        if ((0, node_fs_1.existsSync)(file)) {
            const text = (0, node_fs_1.readFileSync)(file, 'utf8');
            if (text)
                return text;
        }
        await new Promise((r) => setTimeout(r, 50));
    }
    return strict_1.default.fail(`${file} never appeared`);
}
// Node stands in for Blender: it runs the "file" it is handed, which records how it was started.
(0, node_test_1.default)('starts the configured program with the file as its only argument, in the file folder', async () => {
    const file = (0, node_path_1.join)(dir, 'my model & friends.BLEND');
    const marker = (0, node_path_1.join)(dir, 'started.json');
    (0, node_fs_1.writeFileSync)(file, `require('fs').writeFileSync(${JSON.stringify(marker)}, JSON.stringify([process.argv.slice(1), process.cwd()]))`);
    // "Copy as path" in Explorer wraps the path in quotes.
    strict_1.default.equal(await (0, launch_1.launchBlender)(file, ` "${process.execPath}" `, never), undefined);
    const [args, cwd] = JSON.parse(await waitFor(marker));
    strict_1.default.deepEqual(args, [file]);
    strict_1.default.equal(cwd.toLowerCase(), (0, node_path_1.dirname)(file).toLowerCase());
});
(0, node_test_1.default)('reports a configured program that cannot be started', async () => {
    for (const program of [(0, node_path_1.join)(dir, 'no-such-blender.exe'), dir]) {
        const reason = await (0, launch_1.launchBlender)((0, node_path_1.join)(dir, 'a.blend'), program, never);
        strict_1.default.ok(reason?.includes(program), reason);
    }
});
// The system would run a script or program it is asked to "open", so only .blend files are handed over.
(0, node_test_1.default)('refuses a file that is not a .blend file', async () => {
    for (const file of [(0, node_path_1.join)(dir, 'setup.bat'), (0, node_path_1.join)(dir, 'model.blend.exe'), (0, node_path_1.join)(dir, 'blend')]) {
        for (const program of ['', process.execPath]) {
            strict_1.default.match((await (0, launch_1.launchBlender)(file, program, never)), /not a \.blend file/);
        }
    }
});
// Windows looks for a bare program name in the working folder first, which is the folder of the .blend file.
(0, node_test_1.default)('refuses a program that is not given as a full path', async () => {
    const file = (0, node_path_1.join)(dir, 'relative.blend');
    const marker = (0, node_path_1.join)(dir, 'relative.marker');
    (0, node_fs_1.writeFileSync)(file, `require('fs').writeFileSync(${JSON.stringify(marker)}, 'ran')`);
    for (const program of ['node', './node']) {
        strict_1.default.match((await (0, launch_1.launchBlender)(file, program, never)), /full path/);
    }
    await new Promise((r) => setTimeout(r, 500));
    strict_1.default.equal((0, node_fs_1.existsSync)(marker), false);
});
(0, node_test_1.default)('reports a batch file instead of throwing', { skip: process.platform !== 'win32' }, async () => {
    const script = (0, node_path_1.join)(dir, 'wrapper.cmd');
    (0, node_fs_1.writeFileSync)(script, '@echo off\r\n');
    const reason = await (0, launch_1.launchBlender)((0, node_path_1.join)(dir, 'a.blend'), script, never);
    strict_1.default.ok(reason?.includes(script), reason);
});
(0, node_test_1.default)('with no program configured, asks the system to open the file', async () => {
    let asked = 0;
    strict_1.default.equal(await (0, launch_1.launchBlender)('a.blend', '  ', async () => ++asked > 0), undefined);
    strict_1.default.equal(asked, 1);
});
(0, node_test_1.default)('reports a system that cannot open the file', async () => {
    strict_1.default.match((await (0, launch_1.launchBlender)('a.blend', '', async () => false)), /associated with \.blend/);
    const reason = await (0, launch_1.launchBlender)('a.blend', '', async () => {
        throw new Error('shell said no');
    });
    strict_1.default.equal(reason, 'shell said no');
});
//# sourceMappingURL=launch.test.js.map