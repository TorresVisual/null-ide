// The page of the custom editor: mounts the app's editor (../app, embed entry) and connects
// it to the extension host.
import { mountEditor, type EditorHost, type EmbeddedEditor } from '../app/src/embed';
import type { ToWebview } from '../src/documentSync';
import { EditBuffer } from '../src/editBuffer';
import type { ToHost } from '../src/messages';
import type { SetupMessage } from '../src/settings';

declare function acquireVsCodeApi(): { postMessage(message: ToHost): void };

const vscode = acquireVsCodeApi();
const post = (message: ToHost) => vscode.postMessage(message);
const buffer = new EditBuffer(post);

let setup: Extract<SetupMessage, { type: 'setup' }> | undefined;
let editor: EmbeddedEditor | undefined;

// ponytail: no links yet; #175 opens them in IDE tabs.
const noLinks = () => post({ type: 'info', text: 'Opening links is not available in this editor yet.' });

const host: EditorHost = {
    backend: {},
    onChange: content => buffer.typed(content),
    openNote: noLinks,
    openUrl: async () => noLinks(),
    // Only features the IDE leaves out ask for confirmation.
    confirm: async () => {
        post({ type: 'error', text: 'Not available in this editor.' });
        return false;
    },
    message: async text => post({ type: 'info', text }),
    showError: text => post({ type: 'error', text }),
};

window.addEventListener('message', ({ data }: MessageEvent<ToWebview | SetupMessage>) => {
    if (data.type === 'setup') {
        setup = data;
    } else if (data.type === 'settings' && setup) {
        setup = { ...setup, settings: data.settings };
        editor?.update({ settings: data.settings });
    } else if (data.type === 'doc' && setup) {
        buffer.reset(data.seq);
        if (editor) editor.update({ content: data.content });
        else editor = mountEditor(document.getElementById('editor') as HTMLElement, host, { ...setup, content: data.content });
    }
});

document.addEventListener('keydown', event => buffer.keydown(event));
// Focus moving into the workbench, such as to a menu or the text editor.
window.addEventListener('blur', () => buffer.flush());

post({ type: 'ready' });
