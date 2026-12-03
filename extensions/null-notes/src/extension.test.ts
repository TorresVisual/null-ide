import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'fs';
import * as path from 'path';
import { appSettings, SETTINGS } from './settings';

// out/ -> extension root
const root = path.join(__dirname, '..');
const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));

test('the manifest entry point is built', () => {
    assert.ok(existsSync(path.join(root, manifest.main)));
});

test('the editor is the default for Markdown', () => {
    assert.deepEqual(manifest.contributes.customEditors, [{
        viewType: 'null-notes.editor',
        displayName: 'Null Notes',
        selector: [{ filenamePattern: '*.md' }],
        priority: 'default',
    }]);
});

test('the editor title bar has the Source button', () => {
    const find = (command: string) => manifest.contributes.menus['editor/title'].find((m: { command: string }) => m.command === command);
    assert.deepEqual(find('null-notes.openSource'), {
        command: 'null-notes.openSource',
        when: 'activeCustomEditorId == null-notes.editor',
        group: 'navigation@1',
    });
});

test('a Markdown file open as text has an Open in Null Notes button', () => {
    const item = manifest.contributes.menus['editor/title'].find((m: { command: string }) => m.command === 'null-notes.openNotes');
    assert.equal(item.when, 'resourceExtname == .md && activeCustomEditorId != null-notes.editor');
});

test('every editor setting is declared in VS Code', () => {
    assert.deepEqual(
        Object.keys(manifest.contributes.configuration.properties).filter(name => !name.startsWith('null-notes.pdf.')).sort(),
        Object.keys(SETTINGS).map(name => `null-notes.editor.${name}`).sort(),
    );
});

test('VS Code settings reach the editor under the app\'s names', () => {
    const values: Record<string, unknown> = { fontSize: 18, codeIndentChar: 'tab' };

    assert.deepEqual(appSettings(name => values[name]), { proseFontSizePx: 18, codeIndentChar: 'tab' });
});

test('PDF export is a command, a title button and the old shortcut, never on a remote', () => {
    const when = 'activeCustomEditorId == null-notes.editor && !remoteName';
    assert.ok(manifest.contributes.commands.some((c: { command: string }) => c.command === 'null-notes.exportPdf'));
    assert.deepEqual(manifest.contributes.keybindings, [{ command: 'null-notes.exportPdf', key: 'ctrl+shift+alt+p', when }]);
    for (const menu of ['editor/title', 'commandPalette']) {
        assert.equal(manifest.contributes.menus[menu].find((m: { command: string }) => m.command === 'null-notes.exportPdf').when, when);
    }
});

test('the PDF header options are off by default, as in the app', () => {
    for (const name of ['pageNumber', 'title', 'date']) {
        assert.equal(manifest.contributes.configuration.properties[`null-notes.pdf.${name}`].default, false);
    }
});

test('the PDF header options are off by default, as in the app', () => {
    for (const name of ['pageNumber', 'title', 'date']) {
        assert.equal(manifest.contributes.configuration.properties[`null-notes.pdf.${name}`].default, false);
    }
});
