"use strict";
// The HTML of the editor's webview (no vscode import). Its content security policy is what
// keeps script in a note from running, whatever the editor renders.
Object.defineProperty(exports, "__esModule", { value: true });
exports.webviewOptions = webviewOptions;
exports.pageHtml = pageHtml;
/**
 * What the webview may do besides what the policy allows. `lib` is the folder it may load.
 * Forms are off because `form-action` stops only the request: a submit still replaces the
 * editor with an error page. No form of the app's own is in the embedded editor.
 * Command links stay off, which is the default.
 */
function webviewOptions(lib) {
    return { enableScripts: true, enableForms: false, localResourceRoots: [lib] };
}
/** `asset` maps a file in lib/ to its webview URL. */
function pageHtml(cspSource, asset, nonce) {
    const csp = [
        `default-src 'none'`,
        // Neither of these falls back to default-src.
        `base-uri 'none'`,
        `form-action 'none'`,
        `script-src ${cspSource} 'nonce-${nonce}'`,
        `style-src ${cspSource} 'unsafe-inline'`,
        `img-src ${cspSource} data: blob:`,
        `font-src ${cspSource} data:`,
        `worker-src blob:`,
        `connect-src ${cspSource}`,
    ].join('; ');
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<link rel="stylesheet" href="${asset('webview.css')}">
<style>body { margin: 0; padding: 0; height: 100vh; overflow: hidden; } #editor { height: 100%; display: flex; flex-direction: column; } #outline { position: fixed; inset: 0; pointer-events: none; }</style>
</head>
<body>
<div id="editor"></div>
<div id="outline"></div>
<script nonce="${nonce}">window.EXCALIDRAW_ASSET_PATH = ${JSON.stringify(asset('excalidraw-fonts') + '/').replace(/</g, '\\u003c')};</script>
<script type="module" nonce="${nonce}" src="${asset('webview.js')}"></script>
</body>
</html>`;
}
//# sourceMappingURL=page.js.map