'use strict';

import * as path from 'path';
import * as vscode from 'vscode';
import { ActionButtonConfig, OnBusy } from './buttonConfig';
import { findPythonEnv, PythonEnv } from './pythonVenv';
import { resolveVariables, VariableContext } from './variableResolver';
import { TerminalRegistry } from './terminalRegistry';
import { activeWorkspaceFolder } from './workspaceFolder';

function buildVariableContext(): VariableContext {
  const editor = vscode.window.activeTextEditor;
  const doc = editor?.document;
  const folder = activeWorkspaceFolder();
  const fsPath = doc?.uri.fsPath;

  return {
    workspaceFolder: folder?.uri.fsPath,
    file: fsPath,
    fileBasename: fsPath ? path.basename(fsPath) : undefined,
    fileDirname: fsPath ? path.dirname(fsPath) : undefined,
    relativeFile: doc ? vscode.workspace.asRelativePath(doc.uri) : undefined,
    selectedText: editor && !editor.selection.isEmpty ? editor.document.getText(editor.selection) : undefined,
    lineNumber: editor ? String(editor.selection.active.line + 1) : undefined,
    env: process.env,
  };
}

/** The venv of the folder the button runs in, or the interpreter that project configured. */
function pythonEnvFor(cwd: string | undefined, command: string): PythonEnv | undefined {
  const folder = (cwd ? vscode.workspace.getWorkspaceFolder(vscode.Uri.file(cwd)) : undefined) ?? activeWorkspaceFolder();
  const dirs = [...new Set([cwd, folder?.uri.fsPath].filter((d): d is string => !!d))];
  if (dirs.length === 0) { return undefined; }
  // Only what the project sets: a user-wide interpreter must not override a project's venv.
  const setting = vscode.workspace.getConfiguration('python', folder?.uri).inspect<string>('defaultInterpreterPath');
  const value = setting?.workspaceFolderValue ?? setting?.workspaceValue;
  const configured = value ? resolveVariables(value, { workspaceFolder: folder?.uri.fsPath, env: process.env }) : undefined;
  const os = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'osx' : 'linux';
  const terminalEnv = vscode.workspace.getConfiguration('terminal.integrated', folder?.uri).get<Record<string, string | null>>(`env.${os}`);
  return findPythonEnv({ dirs, root: folder?.uri.fsPath, configured, platform: process.platform, processEnv: process.env, terminalEnv, command });
}

export async function runButton(button: ActionButtonConfig, registry: TerminalRegistry): Promise<void> {
  if (button.saveAll) {
    await vscode.workspace.saveAll();
  }

  const ctx = buildVariableContext();
  // Running with a literal "${file}" in the command is never what the user meant.
  const missing: string[] = [];
  const resolve = (text: string) => resolveVariables(text, ctx, missing);
  const refuseIfUnresolved = (): boolean => {
    if (missing.length === 0) { return false; }
    void vscode.window.showWarningMessage(`"${button.label}" was not run: ${[...new Set(missing)].join(', ')} could not be resolved (open a file, folder or selection first).`);
    return true;
  };

  if (button.type === 'vscode-command') {
    const args = (button.args ?? []).map(a => (typeof a === 'string' ? resolve(a) : a));
    if (refuseIfUnresolved()) { return; }
    await vscode.commands.executeCommand(button.command, ...args);
    return;
  }

  const cwd = button.cwd ? resolve(button.cwd) : ctx.workspaceFolder;
  const command = resolve(button.command);
  if (refuseIfUnresolved()) { return; }
  const python = pythonEnvFor(cwd, command);
  const run = () => {
    if (python?.foreignNames) {
      const names = python.foreignNames.map(n => `\`${n}\``).join(' and ');
      void vscode.window.showWarningMessage(`"${button.label}": ${names} is not the interpreter of ${python.label}; it is looked up on your PATH.`);
    }
    return registry.dispatch(button.id, button.label, command, { cwd, focus: button.focus, problemMatcher: button.problemMatcher, python });
  };

  if (!registry.isBusy(button.id)) {
    await run();
    return;
  }

  // Still running: typing the command again would feed the live process's stdin.
  const choice = button.onBusy === 'ask' ? await askWhatToDo(button.label) : button.onBusy;
  if (choice === 'restart') {
    await registry.interrupt(button.id);
    await run();
  } else if (choice === 'show') {
    registry.show(button.id);
  } else if (choice === 'run') {
    await run();
  }
}

async function askWhatToDo(label: string): Promise<Exclude<OnBusy, 'ask'> | undefined> {
  const picked = await vscode.window.showQuickPick(
    [
      { label: '$(debug-restart) Restart', detail: 'Stop it with Ctrl+C, then run it again', value: 'restart' as const },
      { label: '$(terminal) Show terminal', detail: 'Leave it running and look at its output', value: 'show' as const },
      { label: '$(warning) Run anyway', detail: 'Type the command into the running process', value: 'run' as const },
    ],
    { title: `"${label}" is still running` },
  );
  return picked?.value;
}
