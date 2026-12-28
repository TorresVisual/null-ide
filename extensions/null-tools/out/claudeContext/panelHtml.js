'use strict';
Object.defineProperty(exports, "__esModule", { value: true });
exports.esc = esc;
exports.renderPanelHtml = renderPanelHtml;
const claudeContext_1 = require("./claudeContext");
function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
// No script at all: the host rewrites the whole document on each update. The numbers that
// vary (fill, marker) go into the nonce'd <style> block, so no inline style attributes are needed.
function renderPanelHtml(model, highTokens, nonce) {
    const bucket = model?.bucket ?? 'unknown';
    const fill = model?.pct ?? 0;
    const marker = model ? Math.min(100, +((highTokens / model.window) * 100).toFixed(1)) : 0;
    const csp = `default-src 'none'; style-src 'nonce-${nonce}'`;
    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<style nonce="${nonce}">
body{font-family:var(--vscode-font-family);color:var(--vscode-foreground);padding:8px 12px}
.bar{position:relative;height:10px;border-radius:5px;background:var(--vscode-editorWidget-border,#8884);margin:8px 0}
.fill{height:100%;border-radius:5px;background:var(--vscode-charts-green);width:${fill}%}
.warn .fill{background:var(--vscode-charts-yellow)}
.high .fill{background:var(--vscode-charts-red)}
.marker{position:absolute;top:-3px;bottom:-3px;width:2px;background:var(--vscode-foreground);opacity:.6;left:${marker}%}
.title{font-weight:600}
.dim{opacity:.7;font-size:.9em}
</style></head>
<body><main class="${bucket}">
<div class="title">${esc(model ? model.title : 'Claude Context')}</div>
<div class="bar"><div class="fill"></div><div class="marker"></div></div>
<div>${esc((0, claudeContext_1.formatContext)(model))}</div>
<div class="dim">${model ? `${esc(model.model)} · red from ${(0, claudeContext_1.formatTokens)(highTokens)}` : 'No usage yet'}</div>
</main></body></html>`;
}
//# sourceMappingURL=panelHtml.js.map