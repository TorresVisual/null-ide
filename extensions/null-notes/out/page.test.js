"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const page_1 = require("./page");
const html = (0, page_1.pageHtml)('https://webview.test', file => `https://webview.test/lib/${file}`, 'N0NCE');
const policy = /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(html)?.[1] ?? '';
(0, node_test_1.default)('the page allows only the sources the editor needs', () => {
    strict_1.default.deepEqual(policy.split('; '), [
        `default-src 'none'`,
        // Neither of these falls back to default-src.
        `base-uri 'none'`,
        `form-action 'none'`,
        // No 'unsafe-inline' or 'unsafe-eval': script written in a note stays text.
        `script-src https://webview.test 'nonce-N0NCE'`,
        `style-src https://webview.test 'unsafe-inline'`,
        `img-src https://webview.test data: blob:`,
        `font-src https://webview.test data:`,
        `worker-src blob:`,
        `connect-src https://webview.test`,
    ]);
});
(0, node_test_1.default)('the policy comes before anything it has to govern', () => {
    strict_1.default.ok(html.indexOf('Content-Security-Policy') < html.search(/<(link|style|script|body)\b/));
});
(0, node_test_1.default)('the page runs the editor bundle, after pointing diagram fonts at lib/', () => {
    strict_1.default.deepEqual(html.match(/<script\b[^>]*>/g), [
        '<script nonce="N0NCE">',
        '<script type="module" nonce="N0NCE" src="https://webview.test/lib/webview.js">',
    ]);
    strict_1.default.ok(html.includes('window.EXCALIDRAW_ASSET_PATH = "https://webview.test/lib/excalidraw-fonts/";'));
});
(0, node_test_1.default)('the webview may load only lib/, and may not submit forms or run command links', () => {
    // `form-action` alone still lets a submit replace the editor with an error page, so the
    // sandbox refuses forms. `enableCommandUris` stays unset, which is off.
    strict_1.default.deepEqual((0, page_1.webviewOptions)('lib'), { enableScripts: true, enableForms: false, localResourceRoots: ['lib'] });
});
// #183: the one place a string is put into a script is the diagram font path.
(0, node_test_1.default)('a font path cannot close the script it is written into', () => {
    const hostile = (0, page_1.pageHtml)('https://webview.test', file => (file === 'excalidraw-fonts' ? 'x</script><script>alert(1)</script>' : file), 'N0NCE');
    strict_1.default.equal(hostile.match(/<script/g)?.length, 2);
    strict_1.default.ok(!hostile.includes('</script><script>alert'));
});
//# sourceMappingURL=page.test.js.map