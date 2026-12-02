// The backend commands behind ink drawings and imported PDF pages (no vscode import). Display
// only: there is no write_ink, ensure_pdf_dir or import command, so the app's attempt to draw,
// import or insert fails visibly and nothing is written to `Name.ink/` or `Name.pdf/`. Reads
// reuse the host's checked `diagram-read` (text) and `asset-read` (base64) messages.
export type Ask = (message: { type: 'diagram-read'; path: string } | { type: 'asset-read'; src: string }) => Promise<string>;

export function sidecarBackend(ask: Ask): Record<string, (args: Record<string, unknown>) => Promise<unknown>> {
    return {
        read_ink: ({ path }) => ask({ type: 'diagram-read', path: String(path) }),
        read_pdf_page: ({ path }) => ask({ type: 'asset-read', src: String(path) }),
        // Only names the folder (the page's ink sits beside a PDF page); the app's own call creates it.
        ensure_ink_dir: async ({ notePath }) => String(notePath).replace(/\.[^.\\/]*$/, '') + '.ink',
    };
}
