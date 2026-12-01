"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.REMOTE_LIMIT = void 0;
exports.loadView = loadView;
exports.buildHtml = buildHtml;
// What the editor tab shows for one .blend file. No vscode import, so it runs under node --test.
const node_fs_1 = require("node:fs");
const node_zlib_1 = require("node:zlib");
const blendFile_1 = require("./blendFile");
/** A remote file can only be fetched whole, so above this size it is not previewed. */
exports.REMOTE_LIMIT = 50 * 1024 * 1024;
/** The stored picture is about 128 px on its long side; it is shown this many times larger. */
const ZOOM = 2;
function chunk(type, data) {
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE((0, node_zlib_1.crc32)(body), body.length + 4);
    return out;
}
function toPng({ width, height, rgba }) {
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header.set([8, 6, 0, 0, 0], 8); // 8 bits per channel, RGBA
    // PNG rows run top-down, each behind a filter byte; the file stores them bottom-up.
    const rows = [];
    for (let y = height - 1; y >= 0; y--) {
        rows.push(Buffer.from([0]), rgba.subarray(y * width * 4, (y + 1) * width * 4));
    }
    return Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        chunk('IHDR', header),
        chunk('IDAT', (0, node_zlib_1.deflateSync)(Buffer.concat(rows))),
        chunk('IEND', Buffer.alloc(0)),
    ]);
}
async function* once(read) {
    yield await read();
}
async function loadView(source) {
    try {
        if (!('path' in source) && (await source.size()) > exports.REMOTE_LIMIT) {
            return { note: 'This file is too large to preview over a remote connection.' };
        }
        const bytes = 'path' in source ? (0, node_fs_1.createReadStream)(source.path) : once(() => source.read());
        const { version, thumbnail } = await (0, blendFile_1.readPreview)(bytes);
        if (!thumbnail)
            return { version, note: 'No preview picture was saved in this file.' };
        const { width, height } = thumbnail;
        const uri = `data:image/png;base64,${toPng(thumbnail).toString('base64')}`;
        return { version, image: { uri, width, height } };
    }
    catch (e) {
        if (e instanceof blendFile_1.BlendError)
            return { note: e.message };
        return { note: `Could not read the file: ${e instanceof Error ? e.message : String(e)}` };
    }
}
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function buildHtml(view, options) {
    const { nonce, canOpen } = options;
    const name = escape(options.name);
    const { image, note, version } = view;
    const parts = [
        image && `<img src="${image.uri}" width="${image.width * ZOOM}" alt="Saved preview of ${name}">`,
        note && `<p>${escape(note)}</p>`,
        version && `<p class="meta">Saved with Blender ${escape(version)}</p>`,
        canOpen && '<button type="button">Open in Blender</button>',
    ];
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${name}</title>
<style nonce="${nonce}">
body { box-sizing: border-box; min-height: 100vh; margin: 0; padding: 24px; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 12px; text-align: center;
  font-family: var(--vscode-font-family); font-size: var(--vscode-font-size); color: var(--vscode-foreground); }
img { max-width: 100%; height: auto; }
p { margin: 0; }
.meta { color: var(--vscode-descriptionForeground); }
button { border: 0; border-radius: 2px; padding: 6px 14px; font: inherit; cursor: pointer;
  color: var(--vscode-button-foreground); background: var(--vscode-button-background); }
button:hover { background: var(--vscode-button-hoverBackground); }
button:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 2px; }
</style>
</head>
<body>
${parts.filter(Boolean).join('\n')}
<script nonce="${nonce}">
const vscode = acquireVsCodeApi();
document.querySelector('button')?.addEventListener('click', () => vscode.postMessage('open'));
</script>
</body>
</html>`;
}
//# sourceMappingURL=preview.js.map