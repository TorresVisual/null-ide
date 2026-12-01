import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync, zstdCompressSync } from 'node:zlib';
import { blend } from './fixtures';
import { buildHtml, loadView, REMOTE_LIMIT, Source } from './preview';

const dir = mkdtempSync(join(tmpdir(), 'null-blender-test-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));

const local = (name: string, bytes: Buffer): Source => {
  const path = join(dir, name);
  writeFileSync(path, bytes);
  return { path };
};

// One pixel wide: the file stores the bottom row (red) first, then the top row (blue).
const redBelowBlue = Buffer.from([255, 0, 0, 255, 0, 0, 255, 255]);
const sample = blend({ version: '0503', thumbnail: { width: 1, height: 2, rgba: redBelowBlue } });

test('shows the stored picture the right way up, with the version', async () => {
  const view = await loadView(local('a.blend', zstdCompressSync(sample)));
  assert.equal(view.version, '5.3');
  assert.equal(view.note, undefined);
  assert.deepEqual([view.image?.width, view.image?.height], [1, 2]);
  const png = Buffer.from(view.image!.uri.replace('data:image/png;base64,', ''), 'base64');
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = png.indexOf('IDAT');
  const rows = inflateSync(png.subarray(idat + 4, idat + 4 + png.readUInt32BE(idat - 4)));
  // Each PNG row is a filter byte followed by the pixels, top row first.
  assert.deepEqual([...rows], [0, 0, 0, 255, 255, 0, 255, 0, 0, 255]);
});

test('a file without a thumbnail says so and keeps its version', async () => {
  const view = await loadView(local('b.blend', blend({ version: '403' })));
  assert.deepEqual(view, { version: '4.3', note: 'No preview picture was saved in this file.' });
});

test('a corrupt, misnamed or missing file becomes a readable note', async () => {
  assert.deepEqual(await loadView(local('c.blend', Buffer.from('just some text, not a model'))), {
    note: 'This is not a Blender file.',
  });
  assert.deepEqual(await loadView(local('d.blend', sample.subarray(0, 30))), { note: 'The file ends early.' });
  const missing = await loadView({ path: join(dir, 'gone.blend') });
  assert.match(missing.note!, /^Could not read the file: .*ENOENT/);
});

test('a remote file is fetched and previewed', async () => {
  const view = await loadView({ size: async () => sample.length, read: async () => sample });
  assert.equal(view.version, '5.3');
  assert.ok(view.image);
});

test('a large remote file is not fetched', async () => {
  let fetched = false;
  const view = await loadView({
    size: async () => REMOTE_LIMIT + 1,
    read: async () => {
      fetched = true;
      return sample;
    },
  });
  assert.equal(fetched, false);
  assert.match(view.note!, /too large/);
});

const page = (view: Parameters<typeof buildHtml>[0], canOpen = true) =>
  buildHtml(view, { name: 'a<b>".blend', nonce: 'N0NCE', canOpen });

test('the page shows picture, version and button', () => {
  const html = page({ version: '4.3', image: { uri: 'data:image/png;base64,AAAA', width: 128, height: 72 } });
  assert.match(html, /<img [^>]*src="data:image\/png;base64,AAAA"/);
  assert.match(html, /Saved with Blender 4\.3/);
  assert.match(html, /<button[^>]*>Open in Blender<\/button>/);
});

test('the page keeps the button beside a note', () => {
  const html = page({ note: 'No preview picture was saved in this file.' });
  assert.match(html, /No preview picture was saved/);
  assert.match(html, /Open in Blender<\/button>/);
  assert.doesNotMatch(html, /<img/);
});

test('the page offers no button for a file Blender cannot be handed', () => {
  assert.doesNotMatch(page({ version: '4.3' }, false), /<button/);
});

test('the page allows only its own script and inline pictures, and escapes text', () => {
  const html = page({ note: 'Could not read the file: <script>alert(1)</script>' });
  assert.match(html, /default-src 'none'; img-src data:; style-src 'nonce-N0NCE'; script-src 'nonce-N0NCE'/);
  assert.doesNotMatch(html, /<script>alert|a<b>/);
  assert.match(html, /a&lt;b&gt;&quot;\.blend/);
});
