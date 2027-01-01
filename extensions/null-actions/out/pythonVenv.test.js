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
const pythonVenv_1 = require("./pythonVenv");
/** A temp folder holding the given files; removed when the test ends. */
function folder(t, ...files) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'null-venv-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    for (const file of files) {
        fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        fs.writeFileSync(path.join(root, file), '');
    }
    return root;
}
(0, node_test_1.test)('a folder without a venv yields nothing', t => {
    node_assert_1.default.strictEqual((0, pythonVenv_1.findPythonEnv)({ dirs: [folder(t, 'main.py')], platform: 'linux', processEnv: {} }), undefined);
});
(0, node_test_1.test)('a Unix .venv is used: bin goes first on PATH and VIRTUAL_ENV is set', t => {
    const root = folder(t, '.venv/bin/python');
    const found = (0, pythonVenv_1.findPythonEnv)({ dirs: [root], platform: 'linux', processEnv: { PATH: '/usr/bin' } });
    node_assert_1.default.deepStrictEqual(found, {
        label: '.venv',
        env: { PATH: `${path.join(root, '.venv', 'bin')}:/usr/bin`, VIRTUAL_ENV: path.join(root, '.venv') },
    });
});
(0, node_test_1.test)('a Windows venv is used through Scripts\\python.exe, keeping the spelling of Path', t => {
    const root = folder(t, 'venv/Scripts/python.exe');
    const found = (0, pythonVenv_1.findPythonEnv)({ dirs: [root], platform: 'win32', processEnv: { Path: 'C:\\Windows' } });
    node_assert_1.default.deepStrictEqual(found, {
        label: 'venv',
        env: { Path: `${path.join(root, 'venv', 'Scripts')};C:\\Windows`, VIRTUAL_ENV: path.join(root, 'venv') },
    });
});
(0, node_test_1.test)('a venv of the other platform, or a folder without an interpreter, is ignored', t => {
    const root = folder(t, '.venv/Scripts/python.exe', 'venv/readme.txt');
    node_assert_1.default.strictEqual((0, pythonVenv_1.findPythonEnv)({ dirs: [root], platform: 'linux', processEnv: {} }), undefined);
});
(0, node_test_1.test)('.venv wins over venv, and the first folder over the second', t => {
    const root = folder(t, '.venv/bin/python', 'venv/bin/python', 'sub/venv/bin/python');
    node_assert_1.default.strictEqual((0, pythonVenv_1.findPythonEnv)({ dirs: [root], platform: 'linux', processEnv: {} })?.env.VIRTUAL_ENV, path.join(root, '.venv'));
    const sub = path.join(root, 'sub');
    node_assert_1.default.strictEqual((0, pythonVenv_1.findPythonEnv)({ dirs: [sub, root], platform: 'linux', processEnv: {} })?.env.VIRTUAL_ENV, path.join(sub, 'venv'));
});
(0, node_test_1.test)('a configured interpreter wins over .venv', t => {
    const root = folder(t, '.venv/bin/python', 'envs/tools/bin/python', 'envs/tools/pyvenv.cfg');
    const found = (0, pythonVenv_1.findPythonEnv)({ dirs: [root], configured: 'envs/tools/bin/python', platform: 'linux', processEnv: {} });
    node_assert_1.default.strictEqual(found?.label, 'tools');
    node_assert_1.default.strictEqual(found?.env.VIRTUAL_ENV, path.join(root, 'envs', 'tools'));
});
(0, node_test_1.test)('a configured interpreter outside any venv goes on PATH without VIRTUAL_ENV', t => {
    const root = folder(t, 'py312/python.exe');
    const found = (0, pythonVenv_1.findPythonEnv)({ dirs: [root], configured: path.join(root, 'py312', 'python.exe'), platform: 'win32', processEnv: {} });
    node_assert_1.default.deepStrictEqual(found, { label: 'py312', env: { PATH: path.join(root, 'py312') } });
});
(0, node_test_1.test)('a configured value that is a bare command or does not exist falls back to the venv', t => {
    const root = folder(t, '.venv/bin/python');
    for (const configured of ['python', 'gone/bin/python']) {
        node_assert_1.default.strictEqual((0, pythonVenv_1.findPythonEnv)({ dirs: [root], configured, platform: 'linux', processEnv: {} })?.label, '.venv', configured);
    }
});
(0, node_test_1.test)('a relative configured interpreter is read from the project root, not the button folder', t => {
    const root = folder(t, 'env/bin/python', 'env/pyvenv.cfg', 'sub/main.py');
    const found = (0, pythonVenv_1.findPythonEnv)({ dirs: [path.join(root, 'sub'), root], root, configured: 'env/bin/python', platform: 'linux', processEnv: {} });
    node_assert_1.default.strictEqual(found?.env.VIRTUAL_ENV, path.join(root, 'env'));
});
(0, node_test_1.test)('a relative button folder is looked in below the project root', t => {
    const root = folder(t, '.venv/bin/python', 'backend/.venv/bin/python');
    const found = (0, pythonVenv_1.findPythonEnv)({ dirs: ['backend', root], root, platform: 'linux', processEnv: {} });
    node_assert_1.default.strictEqual(found?.env.VIRTUAL_ENV, path.join(root, 'backend', '.venv'));
});
(0, node_test_1.test)('a configured path under the home folder may start with ~', t => {
    const home = folder(t, 'envs/x/bin/python', 'envs/x/pyvenv.cfg');
    const found = (0, pythonVenv_1.findPythonEnv)({ dirs: [folder(t, '.venv/bin/python')], home, configured: '~/envs/x/bin/python', platform: 'linux', processEnv: {} });
    node_assert_1.default.strictEqual(found?.env.VIRTUAL_ENV, path.join(home, 'envs', 'x'));
});
(0, node_test_1.test)('a Windows interpreter outside a venv also brings its Scripts folder, for pip and pytest', t => {
    const root = folder(t, 'conda/python.exe', 'conda/Scripts/pip.exe');
    const found = (0, pythonVenv_1.findPythonEnv)({ dirs: [root], configured: 'conda/python.exe', platform: 'win32', processEnv: {} });
    node_assert_1.default.strictEqual(found?.env.PATH, `${path.join(root, 'conda')};${path.join(root, 'conda', 'Scripts')}`);
});
(0, node_test_1.test)('a system interpreter in bin is named after itself, not "bin"', t => {
    const root = folder(t, 'usr/bin/python3');
    node_assert_1.default.strictEqual((0, pythonVenv_1.findPythonEnv)({ dirs: [root], configured: 'usr/bin/python3', platform: 'linux', processEnv: {} })?.label, 'python3');
});
(0, node_test_1.test)('a configured network share path is never touched', t => {
    const root = folder(t, '.venv/bin/python');
    for (const configured of ['\\\\host\\share\\python.exe', '//host/share/python']) {
        node_assert_1.default.strictEqual((0, pythonVenv_1.findPythonEnv)({ dirs: [root], configured, platform: 'win32', processEnv: {} }), undefined, configured);
    }
});
(0, node_test_1.test)('PATH entries from terminal.integrated.env stay behind the venv', t => {
    const root = folder(t, 'venv/Scripts/python.exe');
    const found = (0, pythonVenv_1.findPythonEnv)({
        dirs: [root], platform: 'win32', processEnv: { Path: 'C:/Windows' },
        terminalEnv: { PATH: 'C:/tools;${env:PATH};${workspaceFolder}/bin' },
    });
    node_assert_1.default.strictEqual(found?.env.Path, `${path.join(root, 'venv', 'Scripts')};C:/tools;C:/Windows;${root}/bin`);
});
(0, node_test_1.test)('a terminal.integrated.env that removes PATH leaves only the venv on it', t => {
    const root = folder(t, '.venv/bin/python');
    const found = (0, pythonVenv_1.findPythonEnv)({ dirs: [root], platform: 'linux', processEnv: { PATH: '/usr/bin' }, terminalEnv: { PATH: null } });
    node_assert_1.default.strictEqual(found?.env.PATH, path.join(root, '.venv', 'bin'));
});
(0, node_test_1.test)('python3 in a Windows venv is reported: the venv has only python.exe', t => {
    const root = folder(t, '.venv/Scripts/python.exe');
    const names = (command) => (0, pythonVenv_1.findPythonEnv)({ dirs: [root], platform: 'win32', processEnv: {}, command })?.foreignNames;
    node_assert_1.default.deepStrictEqual(names('python3 -c "import sys"'), ['python3']);
    node_assert_1.default.deepStrictEqual(names('cd src && python3.exe main.py'), ['python3']);
    for (const command of ['python main.py', 'C:/py/python3 main.py', 'python3-config --libs', 'echo mypython3']) {
        node_assert_1.default.strictEqual(names(command), undefined, command);
    }
});
(0, node_test_1.test)('python next to a configured versioned interpreter is reported when it is missing or another file', t => {
    const root = folder(t, 'x/bin/python3.12', 'y/bin/python3.12', 'y/bin/python');
    for (const configured of ['x/bin/python3.12', 'y/bin/python3.12']) {
        const found = (0, pythonVenv_1.findPythonEnv)({ dirs: [root], configured, platform: 'linux', processEnv: {}, command: 'python main.py' });
        node_assert_1.default.deepStrictEqual(found?.foreignNames, ['python'], configured);
    }
});
(0, node_test_1.test)('python that links to the configured versioned interpreter is not reported', { skip: process.platform === 'win32' }, t => {
    const root = folder(t, 'x/bin/python3.12');
    fs.symlinkSync('python3.12', path.join(root, 'x', 'bin', 'python'));
    const found = (0, pythonVenv_1.findPythonEnv)({ dirs: [root], configured: 'x/bin/python3.12', platform: 'linux', processEnv: {}, command: 'python main.py' });
    node_assert_1.default.strictEqual(found?.foreignNames, undefined);
});
//# sourceMappingURL=pythonVenv.test.js.map