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
/** The Python environment a button should run in; undefined leaves its environment alone. */
function findPythonEnv(query) {
    const interpreter = configuredInterpreter(query) ?? detectedInterpreter(query);
    if (!interpreter) {
        return undefined;
    }
    const { platform, processEnv } = query;
    const binDir = path.dirname(interpreter);
    const parent = path.dirname(binDir);
    const venv = /^(bin|scripts)$/i.test(path.basename(binDir)) && (isFile(path.join(parent, 'pyvenv.cfg')) || VENV_DIRS.includes(path.basename(parent)))
        ? parent
        : undefined;
    // A Windows install or conda env keeps pip and pytest in Scripts, beside python.exe rather than with it.
    const scripts = path.join(binDir, 'Scripts');
    const binDirs = platform === 'win32' && !venv && fs.existsSync(scripts) ? [binDir, scripts] : [binDir];
    // Windows spells it `Path`; a second key with another case would not replace it.
    const pathKey = Object.keys(processEnv).find(k => k.toUpperCase() === 'PATH') ?? 'PATH';
    const oldPath = processEnv[pathKey];
    const delimiter = platform === 'win32' ? ';' : ':';
    return {
        // `bin` says nothing about which Python it is.
        label: venv ? path.basename(venv) : /^(bin|scripts)$/i.test(path.basename(binDir)) ? path.parse(interpreter).base : path.basename(binDir),
        env: {
            [pathKey]: [...binDirs, ...(oldPath ? [oldPath] : [])].join(delimiter),
            ...(venv ? { VIRTUAL_ENV: venv } : {}),
        },
    };
}
//# sourceMappingURL=pythonVenv.js.map