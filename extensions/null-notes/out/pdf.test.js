"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const fs_1 = require("fs");
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const pdf_1 = require("./pdf");
(0, node_test_1.default)('the title is the first heading, else the first line, cut at 60 characters', () => {
    strict_1.default.equal((0, pdf_1.titleFromContent)('intro\n\n## The Plan ##\ntext'), 'The Plan');
    strict_1.default.equal((0, pdf_1.titleFromContent)('\n\nfirst line\nsecond'), 'first line');
    strict_1.default.equal((0, pdf_1.titleFromContent)('---\ntitle: x\n---\n# After\n'), 'After');
    strict_1.default.equal((0, pdf_1.titleFromContent)('# ' + 'a'.repeat(80)), 'a'.repeat(60));
    strict_1.default.equal((0, pdf_1.titleFromContent)(''), 'Untitled');
});
(0, node_test_1.default)('Windows prefers Edge over Chrome', () => {
    const env = { ProgramFiles: 'C:\\Program Files', 'ProgramFiles(x86)': 'C:\\Program Files (x86)' };
    const present = new Set(['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe']);
    strict_1.default.equal((0, pdf_1.findBrowser)('win32', env, f => present.has(f)), 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe');
    present.delete('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe');
    strict_1.default.equal((0, pdf_1.findBrowser)('win32', env, f => present.has(f)), 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe');
});
(0, node_test_1.default)('Linux searches PATH, and no browser gives undefined', () => {
    strict_1.default.equal((0, pdf_1.findBrowser)('linux', { PATH: '/bin:/opt/b' }, f => f === '/opt/b/chromium'), '/opt/b/chromium');
    strict_1.default.equal((0, pdf_1.findBrowser)('linux', { PATH: '/bin' }, () => false), undefined);
    strict_1.default.equal((0, pdf_1.findBrowser)('darwin', {}, () => true), undefined);
});
(0, node_test_1.default)('the printed page carries our own policy and cannot close its style tag', () => {
    const html = (0, pdf_1.printDocument)('a{}</style><script>x</script>', '<p>hi</p>', 'A <b> & C');
    strict_1.default.match(html, /default-src 'none'/);
    strict_1.default.ok(!html.includes('</style><script>'));
    strict_1.default.match(html, /<title>A &lt;b> &amp; C<\/title>/);
});
(0, node_test_1.default)('printing succeeds only when a non-empty PDF appears, whatever the exit code', async () => {
    const dir = await fs_1.promises.mkdtemp(path.join(os.tmpdir(), 'nn-pdf-test-'));
    try {
        const pdf = path.join(dir, 'out.pdf');
        await fs_1.promises.writeFile(pdf, 'old');
        const silent = (_f, _a, _o, done) => done(null);
        await strict_1.default.rejects((0, pdf_1.printToPdf)('b', path.join(dir, 'in.html'), pdf, dir, silent), /wrote no PDF/);
        const writes = (_f, args, _o, done) => {
            const out = args.find(a => a.startsWith('--print-to-pdf=')).slice('--print-to-pdf='.length);
            void fs_1.promises.writeFile(out, '%PDF').then(() => done(null));
        };
        await (0, pdf_1.printToPdf)('b', path.join(dir, 'in.html'), pdf, dir, writes);
        const fails = (_f, _a, _o, done) => done(new Error('boom'));
        await strict_1.default.rejects((0, pdf_1.printToPdf)('b', path.join(dir, 'in.html'), pdf, dir, fails), /boom/);
    }
    finally {
        await fs_1.promises.rm(dir, { recursive: true, force: true });
    }
});
// #183: the webview's markup comes from a note, so the host does not trust it to be clean.
(0, node_test_1.default)('markup from the note cannot redirect, rebase or submit the printed page', () => {
    const html = (0, pdf_1.printDocument)('', '<META http-equiv="refresh" content="0;url=file:///C:/secret.txt"><base href="file:///C:/"><p>hi</p>', 'T');
    strict_1.default.ok(!/<(meta|base)\b/i.test(html.slice(html.indexOf('</head>'))), html);
    strict_1.default.match(html, /<p>hi<\/p>/);
    const policy = /Content-Security-Policy" content="([^"]*)"/.exec(html)?.[1] ?? '';
    strict_1.default.match(policy, /base-uri 'none'/);
    strict_1.default.match(policy, /form-action 'none'/);
});
//# sourceMappingURL=pdf.test.js.map