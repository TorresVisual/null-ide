'use strict';

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

export interface PythonEnv {
  /** Short name shown in the terminal title, e.g. `.venv`. */
  label: string;
  /** Variables to lay over the terminal's or task's environment. */
  env: Record<string, string>;
  /** `python` or `python3` in the command that will not run the project's interpreter. */
  foreignNames?: string[];
}

export interface PythonEnvQuery {
  /** Folders to look for a venv in, nearest first. */
  dirs: string[];
  /** Project root that relative `dirs` and `configured` are read from; defaults to the first of `dirs`. */
  root?: string;
  /** The project's `python.defaultInterpreterPath`, variables already resolved. */
  configured?: string;
  platform: NodeJS.Platform;
  processEnv: NodeJS.ProcessEnv;
  /** What `~` in `configured` stands for. */
  home?: string;
  /** The `terminal.integrated.env.<platform>` setting, which VS Code would otherwise lose to our `PATH`. */
  terminalEnv?: Record<string, string | null>;
  /** The button's command line. */
  command?: string;
}

const VENV_DIRS = ['.venv', 'venv'];

function isFile(file: string): boolean {
  try { return fs.statSync(file).isFile(); } catch { return false; }
}

function venvInterpreter(venv: string, platform: NodeJS.Platform): string | undefined {
  const file = platform === 'win32' ? path.join(venv, 'Scripts', 'python.exe') : path.join(venv, 'bin', 'python');
  return isFile(file) ? file : undefined;
}

/** A bare command such as `python` is the Python extension's default, not a choice of environment. */
function configuredInterpreter({ configured, dirs, root, platform, home = os.homedir() }: PythonEnvQuery): string | undefined {
  // A network share is refused: on Windows even looking at one sends the user's credentials to its host.
  if (!configured || !/[\\/]/.test(configured) || /^[\\/]{2}/.test(configured)) { return undefined; }
  const file = path.resolve(root ?? dirs[0] ?? '', configured.replace(/^~(?=[\\/])/, home));
  return isFile(file) ? file : venvInterpreter(file, platform);
}

function detectedInterpreter({ dirs, root, platform }: PythonEnvQuery): string | undefined {
  for (const dir of dirs) {
    for (const name of VENV_DIRS) {
      const found = venvInterpreter(path.resolve(root ?? '', dir, name), platform);
      if (found) { return found; }
    }
  }
  return undefined;
}

/** `PATH` as a terminal would have it: the configured entry, if any, over the inherited one. */
function terminalPath({ terminalEnv = {}, processEnv, platform, root, dirs }: PythonEnvQuery): { key: string; value: string | undefined } {
  // Windows spells it `Path`; a second key with another case would not replace it.
  const find = (env: object, name: string) =>
    Object.keys(env).find(k => (platform === 'win32' ? k.toUpperCase() === name.toUpperCase() : k === name));
  const inherited = (name: string) => processEnv[find(processEnv, name) ?? name];
  const key = find(processEnv, 'PATH') ?? 'PATH';
  const configuredKey = find(terminalEnv, 'PATH');
  if (configuredKey === undefined) { return { key, value: processEnv[key] }; }
  const value = terminalEnv[configuredKey]
    ?.replace(/\$\{env:([^}]+)\}/g, (_, name: string) => inherited(name) ?? '')
    .replace(/\$\{workspaceFolder\}/g, () => root ?? dirs[0] ?? '');
  return { key, value };
}

/** Which of `python` and `python3` the command calls although it would not reach `interpreter`. */
function foreignNames(command: string, interpreter: string, binDirs: string[], venv: string | undefined, platform: NodeJS.Platform): string[] {
  const windows = platform === 'win32';
  // Only a bare name is looked up on PATH; `./python` or `/usr/bin/python` says which one is meant.
  const called = new Set([...command.matchAll(/(?<=^|[\s;&|("'])(python3?)(?:\.exe)?(?=$|[\s;&|)"'])/g)].map(m => m[1]));
  return [...called].filter(name => {
    const found = binDirs.map(dir => path.join(dir, windows ? `${name}.exe` : name)).find(isFile);
    if (!found) { return true; }
    // Every name in a venv, or beside a Windows python.exe, belongs to that install.
    if (venv || (windows && path.basename(interpreter).toLowerCase() === 'python.exe')) { return false; }
    return fs.realpathSync(found) !== fs.realpathSync(interpreter);
  });
}

/** The Python environment a button should run in; undefined leaves its environment alone. */
export function findPythonEnv(query: PythonEnvQuery): PythonEnv | undefined {
  const interpreter = configuredInterpreter(query) ?? detectedInterpreter(query);
  if (!interpreter) { return undefined; }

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
