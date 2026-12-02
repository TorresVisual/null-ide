"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SETTINGS = void 0;
exports.appSettings = appSettings;
// `null-notes.editor.*` -> the editor's own setting name (AppSettings in the app).
exports.SETTINGS = {
    maxWidth: 'editorMaxWidthPx',
    fontSize: 'proseFontSizePx',
    lineHeight: 'proseLineHeight',
    codeFontSize: 'codeFontSizePx',
    codeTheme: 'codeTheme',
    codeIndentWidth: 'codeIndentWidth',
    codeIndentChar: 'codeIndentChar',
    // Not the app's: the page's own outline rail.
    outline: 'outline',
};
function appSettings(get) {
    return Object.fromEntries(Object.entries(exports.SETTINGS)
        .map(([name, appName]) => [appName, get(name)])
        .filter(([, value]) => value !== undefined));
}
//# sourceMappingURL=settings.js.map