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
exports.findPythonEnv = findPythonEnv;
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const VENV_DIRS = ['.venv', 'venv'];
function isFile(file) {
    try {
        return fs.statSync(file).isFile();
    }
    catch {
        return false;
    }
}
function venvInterpreter(venv, platform) {
    const file = platform === 'win32' ? path.join(venv, 'Scripts', 'python.exe') : path.join(venv, 'bin', 'python');
    return isFile(file) ? file : undefined;
}
/** A bare command such as `python` is the Python extension's default, not a choice of environment. */
function configuredInterpreter({ configured, dirs, root, platform, home = os.homedir() }) {
    // A network share is refused: on Windows even looking at one sends the user's credentials to its host.
    if (!configured || !/[\\/]/.test(configured) || /^[\\/]{2}/.test(configured)) {
        return undefined;
    }
    const file = path.resolve(root ?? dirs[0] ?? '', configured.replace(/^~(?=[\\/])/, home));
    return isFile(file) ? file : venvInterpreter(file, platform);
}
function detectedInterpreter({ dirs, root, platform }) {
    for (const dir of dirs) {
        for (const name of VENV_DIRS) {
            const found = venvInterpreter(path.resolve(root ?? '', dir, name), platform);
            if (found) {
                return found;
            }
        }
    }
    return undefined;
}
/** `PATH` as a terminal would have it: the configured entry, if any, over the inherited one. */
function terminalPath({ terminalEnv = {}, processEnv, platform, root, dirs }) {
    // Windows spells it `Path`; a second key with another case would not replace it.
    const find = (env, name) => Object.keys(env).find(k => (platform === 'win32' ? k.toUpperCase() === name.toUpperCase() : k === name));
    const inherited = (name) => processEnv[find(processEnv, name) ?? name];
    const key = find(processEnv, 'PATH') ?? 'PATH';
    const configuredKey = find(terminalEnv, 'PATH');
    if (configuredKey === undefined) {
        return { key, value: processEnv[key] };
    }
    const value = terminalEnv[configuredKey]
        ?.replace(/\$\{env:([^}]+)\}/g, (_, name) => inherited(name) ?? '')
        .replace(/\$\{workspaceFolder\}/g, () => root ?? dirs[0] ?? '');
    return { key, value };
}
/** Which of `python` and `python3` the command calls although it would not reach `interpreter`. */
function foreignNames(command, interpreter, binDirs, venv, platform) {
    const windows = platform === 'win32';
    // Only a bare name is looked up on PATH; `./python` or `/usr/bin/python` says which one is meant.
    const called = new Set([...command.matchAll(/(?<=^|[\s;&|("'])(python3?)(?:\.exe)?(?=$|[\s;&|)"'])/g)].map(m => m[1]));
    return [...called].filter(name => {
        const found = binDirs.map(dir => path.join(dir, windows ? `${name}.exe` : name)).find(isFile);
        if (!found) {
            return true;
        }
        // Every name in a venv, or beside a Windows python.exe, belongs to that install.
        if (venv || (windows && path.basename(interpreter).toLowerCase() === 'python.exe')) {
            return false;
        }
        return fs.realpathSync(found) !== fs.realpathSync(interpreter);
    });
}
/** The Python environment a button should run in; undefined leaves its environment alone. */
function findPythonEnv(query) {
    const interpreter = configuredInterpreter(query) ?? detectedInterpreter(query);
    if (!interpreter) {
        return undefined;
    }
    const { platform, command } = query;
    const binDir = path.dirname(interpreter);
    const parent = path.dirname(binDir);
    const venv = /^(bin|scripts)$/i.test(path.basename(binDir)) && (isFile(path.join(parent, 'pyvenv.cfg')) || VENV_DIRS.includes(path.basename(parent)))
        ? parent
        : undefined;
    // A Windows install or conda env keeps pip and pytest in Scripts, beside python.exe rather than with it.
    const scripts = path.join(binDir, 'Scripts');
    const binDirs = platform === 'win32' && !venv && fs.existsSync(scripts) ? [binDir, scripts] : [binDir];
    const { key: pathKey, value: oldPath } = terminalPath(query);
    const delimiter = platform === 'win32' ? ';' : ':';
    const foreign = command ? foreignNames(command, interpreter, binDirs, venv, platform) : [];
    return {
        ...(foreign.length ? { foreignNames: foreign } : {}),
        // `bin` says nothing about which Python it is.
        label: venv ? path.basename(venv) : /^(bin|scripts)$/i.test(path.basename(binDir)) ? path.parse(interpreter).base : path.basename(binDir),
        env: {
            [pathKey]: [...binDirs, ...(oldPath ? [oldPath] : [])].join(delimiter),
            ...(venv ? { VIRTUAL_ENV: venv } : {}),
        },
    };
}
//# sourceMappingURL=pythonVenv.js.map