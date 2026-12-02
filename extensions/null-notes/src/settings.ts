// `null-notes.editor.*` -> the editor's own setting name (AppSettings in the app).
export const SETTINGS = {
    maxWidth: 'editorMaxWidthPx',
    fontSize: 'proseFontSizePx',
    lineHeight: 'proseLineHeight',
    codeFontSize: 'codeFontSizePx',
    codeTheme: 'codeTheme',
    codeIndentWidth: 'codeIndentWidth',
    codeIndentChar: 'codeIndentChar',
    // Not the app's: the page's own outline rail.
    outline: 'outline',
} as const;

export function appSettings(get: (name: string) => unknown): Record<string, unknown> {
    return Object.fromEntries(
        Object.entries(SETTINGS)
            .map(([name, appName]) => [appName, get(name)])
            .filter(([, value]) => value !== undefined),
    );
}

/** What the webview needs besides the document. */
export type SetupMessage =
    | { type: 'setup'; notePath: string; workspace: string; settings: Record<string, unknown> }
    | { type: 'settings'; settings: Record<string, unknown> };
