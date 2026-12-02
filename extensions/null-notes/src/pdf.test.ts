import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { findBrowser, printDocument, printToPdf, titleFromContent } from './pdf';

test('the title is the first heading, else the first line, cut at 60 characters', () => {
    assert.equal(titleFromContent('intro\n\n## The Plan ##\ntext'), 'The Plan');
    assert.equal(titleFromContent('\n\nfirst line\nsecond'), 'first line');
    assert.equal(titleFromContent('---\ntitle: x\n---\n# After\n'), 'After');
    assert.equal(titleFromContent('# ' + 'a'.repeat(80)), 'a'.repeat(60));
    assert.equal(titleFromContent(''), 'Untitled');
});

test('Windows prefers Edge over Chrome', () => {
    const env = { ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)' };
    const present = new Set(['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe']);
    assert.equal(findBrowser('win32', env, f => present.has(f)), 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe');
    present.delete('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe');
    assert.equal(findBrowser('win32', env, f => present.has(f)), 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe');
});

test('Linux searches PATH, and no browser gives undefined', () => {
    assert.equal(findBrowser('linux', { PATH: '/bin:/opt/b' }, f => f === '/opt/b/chromium'), '/opt/b/chromium');
    assert.equal(findBrowser('linux', { PATH: '/bin' }, () => false), undefined);
    assert.equal(findBrowser('darwin', {}, () => true), undefined);
});

test('the printed page carries our own policy and cannot close its style tag', () => {
    const html = printDocument('a{}</style><script>x</script>', '<p>hi</p>', 'A <b> & C');
    assert.match(html, /default-src 'none'/);
    assert.ok(!html.includes('</style><script>'));
    assert.match(html, /<title>A &lt;b> &amp; C<\/title>/);
});

test('printing succeeds only when a non-empty PDF appears, whatever the exit code', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nn-pdf-test-'));
    try {
        const pdf = path.join(dir, 'out.pdf');
        await fs.writeFile(pdf, 'old');
        const silent = (_f: string, _a: string[], _o: unknown, done: (e: Error | null) => void) => done(null);
        await assert.rejects(printToPdf('b', path.join(dir, 'in.html'), pdf, dir, silent), /wrote no PDF/);
        const writes = (_f: string, args: string[], _o: unknown, done: (e: Error | null) => void) => {
            const out = args.find(a => a.startsWith('--print-to-pdf='))!.slice('--print-to-pdf='.length);
            void fs.writeFile(out, '%PDF').then(() => done(null));
        };
        await printToPdf('b', path.join(dir, 'in.html'), pdf, dir, writes);
        const fails = (_f: string, _a: string[], _o: unknown, done: (e: Error | null) => void) => done(new Error('boom'));
        await assert.rejects(printToPdf('b', path.join(dir, 'in.html'), pdf, dir, fails), /boom/);
    } finally {
        await fs.rm(dir, { recursive: true, force: true });
    }
});

// #183: the webview's markup comes from a note, so the host does not trust it to be clean.
test('markup from the note cannot redirect, rebase or submit the printed page', () => {
    const html = printDocument('', '<META http-equiv="refresh" content="0;url=file:///C:/secret.txt"><base href="file:///C:/"><p>hi</p>', 'T');
    assert.ok(!/<(meta|base)\b/i.test(html.slice(html.indexOf('</head>'))), html);
    assert.match(html, /<p>hi<\/p>/);
    const policy = /Content-Security-Policy" content="([^"]*)"/.exec(html)?.[1] ?? '';
    assert.match(policy, /base-uri 'none'/);
    assert.match(policy, /form-action 'none'/);
});
