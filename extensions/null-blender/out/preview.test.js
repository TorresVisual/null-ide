"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const node_fs_1 = require("node:fs");
const node_os_1 = require("node:os");
const node_path_1 = require("node:path");
const node_zlib_1 = require("node:zlib");
const fixtures_1 = require("./fixtures");
const preview_1 = require("./preview");
const dir = (0, node_fs_1.mkdtempSync)((0, node_path_1.join)((0, node_os_1.tmpdir)(), 'null-blender-test-'));
node_test_1.default.after(() => (0, node_fs_1.rmSync)(dir, { recursive: true, force: true }));
const local = (name, bytes) => {
    const path = (0, node_path_1.join)(dir, name);
    (0, node_fs_1.writeFileSync)(path, bytes);
    return { path };
};
// One pixel wide: the file stores the bottom row (red) first, then the top row (blue).
const redBelowBlue = Buffer.from([255, 0, 0, 255, 0, 0, 255, 255]);
const sample = (0, fixtures_1.blend)({ version: '0503', thumbnail: { width: 1, height: 2, rgba: redBelowBlue } });
(0, node_test_1.default)('shows the stored picture the right way up, with the version', async () => {
    const view = await (0, preview_1.loadView)(local('a.blend', (0, node_zlib_1.zstdCompressSync)(sample)));
    strict_1.default.equal(view.version, '5.3');
    strict_1.default.equal(view.note, undefined);
    strict_1.default.deepEqual([view.image?.width, view.image?.height], [1, 2]);
    const png = Buffer.from(view.image.uri.replace('data:image/png;base64,', ''), 'base64');
    strict_1.default.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    const idat = png.indexOf('IDAT');
    const rows = (0, node_zlib_1.inflateSync)(png.subarray(idat + 4, idat + 4 + png.readUInt32BE(idat - 4)));
    // Each PNG row is a filter byte followed by the pixels, top row first.
    strict_1.default.deepEqual([...rows], [0, 0, 0, 255, 255, 0, 255, 0, 0, 255]);
});
(0, node_test_1.default)('a file without a thumbnail says so and keeps its version', async () => {
    const view = await (0, preview_1.loadView)(local('b.blend', (0, fixtures_1.blend)({ version: '403' })));
    strict_1.default.deepEqual(view, { version: '4.3', note: 'No preview picture was saved in this file.' });
});
(0, node_test_1.default)('a corrupt, misnamed or missing file becomes a readable note', async () => {
    strict_1.default.deepEqual(await (0, preview_1.loadView)(local('c.blend', Buffer.from('just some text, not a model'))), {
        note: 'This is not a Blender file.',
    });
    strict_1.default.deepEqual(await (0, preview_1.loadView)(local('d.blend', sample.subarray(0, 30))), { note: 'The file ends early.' });
    const missing = await (0, preview_1.loadView)({ path: (0, node_path_1.join)(dir, 'gone.blend') });
    strict_1.default.match(missing.note, /^Could not read the file: .*ENOENT/);
});
(0, node_test_1.default)('a remote file is fetched and previewed', async () => {
    const view = await (0, preview_1.loadView)({ size: async () => sample.length, read: async () => sample });
    strict_1.default.equal(view.version, '5.3');
    strict_1.default.ok(view.image);
});
(0, node_test_1.default)('a large remote file is not fetched', async () => {
    let fetched = false;
    const view = await (0, preview_1.loadView)({
        size: async () => preview_1.REMOTE_LIMIT + 1,
        read: async () => {
            fetched = true;
            return sample;
        },
    });
    strict_1.default.equal(fetched, false);
    strict_1.default.match(view.note, /too large/);
});
const page = (view, canOpen = true) => (0, preview_1.buildHtml)(view, { name: 'a<b>".blend', nonce: 'N0NCE', canOpen });
(0, node_test_1.default)('the page shows picture, version and button', () => {
    const html = page({ version: '4.3', image: { uri: 'data:image/png;base64,AAAA', width: 128, height: 72 } });
    strict_1.default.match(html, /<img [^>]*src="data:image\/png;base64,AAAA"/);
    strict_1.default.match(html, /Saved with Blender 4\.3/);
    strict_1.default.match(html, /<button[^>]*>Open in Blender<\/button>/);
});
(0, node_test_1.default)('the page keeps the button beside a note', () => {
    const html = page({ note: 'No preview picture was saved in this file.' });
    strict_1.default.match(html, /No preview picture was saved/);
    strict_1.default.match(html, /Open in Blender<\/button>/);
    strict_1.default.doesNotMatch(html, /<img/);
});
(0, node_test_1.default)('the page offers no button for a file Blender cannot be handed', () => {
    strict_1.default.doesNotMatch(page({ version: '4.3' }, false), /<button/);
});
(0, node_test_1.default)('the page allows only its own script and inline pictures, and escapes text', () => {
    const html = page({ note: 'Could not read the file: <script>alert(1)</script>' });
    strict_1.default.match(html, /default-src 'none'; img-src data:; style-src 'nonce-N0NCE'; script-src 'nonce-N0NCE'/);
    strict_1.default.doesNotMatch(html, /<script>alert|a<b>/);
    strict_1.default.match(html, /a&lt;b&gt;&quot;\.blend/);
});
//# sourceMappingURL=preview.test.js.map