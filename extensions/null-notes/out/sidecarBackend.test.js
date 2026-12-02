"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const sidecarBackend_1 = require("./sidecarBackend");
const sent = [];
const ask = async (message) => {
    sent.push(message);
    return 'reply';
};
const backend = (0, sidecarBackend_1.sidecarBackend)(ask);
(0, node_test_1.default)('ink and PDF page reads go to the host as reads', async () => {
    strict_1.default.equal(await backend.read_ink({ path: '/w/n.ink/a.svg' }), 'reply');
    strict_1.default.equal(await backend.read_pdf_page({ path: '/w/n.pdf/p1.png' }), 'reply');
    strict_1.default.deepEqual(sent, [
        { type: 'diagram-read', path: '/w/n.ink/a.svg' },
        { type: 'asset-read', src: '/w/n.pdf/p1.png' },
    ]);
});
(0, node_test_1.default)('the ink folder name is worked out without creating it', async () => {
    strict_1.default.equal(await backend.ensure_ink_dir({ notePath: 'C:\\w\\Lecture 7.md' }), 'C:\\w\\Lecture 7.ink');
    strict_1.default.equal(await backend.ensure_ink_dir({ notePath: '/w/Lecture 7.md' }), '/w/Lecture 7.ink');
});
(0, node_test_1.default)('nothing here can write or create a sidecar', () => {
    strict_1.default.deepEqual(Object.keys(backend).sort(), ['ensure_ink_dir', 'read_ink', 'read_pdf_page']);
});
//# sourceMappingURL=sidecarBackend.test.js.map