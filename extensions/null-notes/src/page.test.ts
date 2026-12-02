import test from 'node:test';
import assert from 'node:assert/strict';
import { pageHtml, webviewOptions } from './page';

const html = pageHtml('https://webview.test', file => `https://webview.test/lib/${file}`, 'N0NCE');
const policy = /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(html)?.[1] ?? '';

test('the page allows only the sources the editor needs', () => {
    assert.deepEqual(policy.split('; '), [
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

test('the policy comes before anything it has to govern', () => {
    assert.ok(html.indexOf('Content-Security-Policy') < html.search(/<(link|style|script|body)\b/));
});

test('the page runs the editor bundle, after pointing diagram fonts at lib/', () => {
    assert.deepEqual(html.match(/<script\b[^>]*>/g), [
        '<script nonce="N0NCE">',
        '<script type="module" nonce="N0NCE" src="https://webview.test/lib/webview.js">',
    ]);
    assert.ok(html.includes('window.EXCALIDRAW_ASSET_PATH = "https://webview.test/lib/excalidraw-fonts/";'));
});

test('the webview may load only lib/, and may not submit forms or run command links', () => {
    // `form-action` alone still lets a submit replace the editor with an error page, so the
    // sandbox refuses forms. `enableCommandUris` stays unset, which is off.
    assert.deepEqual(webviewOptions('lib'), { enableScripts: true, enableForms: false, localResourceRoots: ['lib'] });
});

// #183: the one place a string is put into a script is the diagram font path.
test('a font path cannot close the script it is written into', () => {
    const hostile = pageHtml('https://webview.test', file => (file === 'excalidraw-fonts' ? 'x</script><script>alert(1)</script>' : file), 'N0NCE');
    assert.equal(hostile.match(/<script/g)?.length, 2);
    assert.ok(!hostile.includes('</script><script>alert'));
});
