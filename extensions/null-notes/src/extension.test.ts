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

test('the editor is offered for Markdown without becoming the default', () => {
    assert.deepEqual(manifest.contributes.customEditors, [{
        viewType: 'null-notes.editor',
        displayName: 'Null Notes',
        selector: [{ filenamePattern: '*.md' }],
        priority: 'option',
    }]);
});

test('the editor title bar has the Source button', () => {
    assert.deepEqual(manifest.contributes.menus['editor/title'], [{
        command: 'null-notes.openSource',
        when: 'activeCustomEditorId == null-notes.editor',
        group: 'navigation@1',
    }]);
});

test('every editor setting is declared in VS Code', () => {
    assert.deepEqual(
        Object.keys(manifest.contributes.configuration.properties).sort(),
        Object.keys(SETTINGS).map(name => `null-notes.editor.${name}`).sort(),
    );
});

test('VS Code settings reach the editor under the app\'s names', () => {
    const values: Record<string, unknown> = { fontSize: 18, codeIndentChar: 'tab' };

    assert.deepEqual(appSettings(name => values[name]), { proseFontSizePx: 18, codeIndentChar: 'tab' });
});
