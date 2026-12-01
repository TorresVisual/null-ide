import { randomBytes } from 'node:crypto';
import { posix } from 'node:path';
import * as vscode from 'vscode';
import { launchBlender } from './launch';
import { buildHtml, loadView, Source } from './preview';

const VIEW_TYPE = 'null-blender.preview';
const SETTING = 'null-blender.path';

async function openInBlender(uri: vscode.Uri): Promise<void> {
  const configured = vscode.workspace.getConfiguration().get<string>(SETTING, '');
  const reason = await launchBlender(uri.fsPath, configured, () => vscode.env.openExternal(uri));
  if (!reason) return;
  const choice = await vscode.window.showErrorMessage(`Could not open in Blender: ${reason}`, 'Open Settings');
  if (choice) await vscode.commands.executeCommand('workbench.action.openSettings', SETTING);
}

const sourceOf = (uri: vscode.Uri): Source =>
  uri.scheme === 'file'
    ? { path: uri.fsPath }
    : {
        size: async () => (await vscode.workspace.fs.stat(uri)).size,
        read: async () => vscode.workspace.fs.readFile(uri),
      };

const provider: vscode.CustomReadonlyEditorProvider = {
  openCustomDocument: (uri) => ({ uri, dispose: () => {} }),
  async resolveCustomEditor({ uri }, panel) {
    // Blender runs on this machine, so only a file on this machine can be handed to it.
    const canOpen = uri.scheme === 'file';
    panel.webview.options = { enableScripts: true, localResourceRoots: [] };
    panel.webview.onDidReceiveMessage((message) => {
      if (message === 'open' && canOpen) void openInBlender(uri);
    });
    panel.webview.html = buildHtml(await loadView(sourceOf(uri)), {
      name: posix.basename(uri.path),
      nonce: randomBytes(16).toString('hex'),
      canOpen,
    });
  },
};

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(VIEW_TYPE, provider, { supportsMultipleEditorsPerDocument: true }),
    vscode.commands.registerCommand('null-blender.open', (uri?: vscode.Uri) =>
      uri?.scheme === 'file' ? openInBlender(uri) : undefined,
    ),
  );
}
