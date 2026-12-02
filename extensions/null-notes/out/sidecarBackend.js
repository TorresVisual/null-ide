"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sidecarBackend = sidecarBackend;
function sidecarBackend(ask) {
    return {
        read_ink: ({ path }) => ask({ type: 'diagram-read', path: String(path) }),
        read_pdf_page: ({ path }) => ask({ type: 'asset-read', src: String(path) }),
        // Only names the folder (the page's ink sits beside a PDF page); the app's own call creates it.
        ensure_ink_dir: async ({ notePath }) => String(notePath).replace(/\.[^.\\/]*$/, '') + '.ink',
    };
}
//# sourceMappingURL=sidecarBackend.js.map