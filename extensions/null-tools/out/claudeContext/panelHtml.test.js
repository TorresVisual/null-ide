'use strict';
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
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const assert = __importStar(require("node:assert/strict"));
const claudeContext_1 = require("./claudeContext");
const panelHtml_1 = require("./panelHtml");
const SETTINGS = { windowSize: 'auto', warnTokens: 150_000, highTokens: 300_000 };
function model(tokens, title = 'T') {
    return (0, claudeContext_1.buildModel)({ sessionId: 's', model: 'claude-sonnet-5-5', tokens }, title, SETTINGS);
}
(0, node_test_1.test)('panel html has no script and a strict CSP', () => {
    const html = (0, panelHtml_1.renderPanelHtml)(model(100_200), 300_000, 'abc123');
    assert.ok(!html.includes('<script'));
    assert.ok(html.includes("default-src 'none'"));
    assert.ok(html.includes("style-src 'nonce-abc123'"));
    assert.ok(!html.includes('script-src'));
    assert.ok(html.includes('<style nonce="abc123">'));
});
(0, node_test_1.test)('panel html escapes the session title', () => {
    const html = (0, panelHtml_1.renderPanelHtml)(model(10, '<b>x</b>'), 300_000, 'n');
    assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;'));
    assert.ok(!html.includes('<b>x</b>'));
});
(0, node_test_1.test)('panel html places the high marker and the fill from the model', () => {
    const html = (0, panelHtml_1.renderPanelHtml)(model(100_200), 300_000, 'n');
    assert.ok(html.includes('left:30%'));
    assert.ok(html.includes('width:10%'));
    assert.ok(html.includes('100.2k / 1.0M (10%)'));
});
(0, node_test_1.test)('panel html shows a dash when usage is unknown', () => {
    const html = (0, panelHtml_1.renderPanelHtml)(undefined, 300_000, 'n');
    assert.ok(html.includes('—'));
    assert.ok(html.includes('class="unknown"'));
});
(0, node_test_1.test)('panel html carries the bucket as the root class', () => {
    assert.ok((0, panelHtml_1.renderPanelHtml)(model(10), 300_000, 'n').includes('class="ok"'));
    assert.ok((0, panelHtml_1.renderPanelHtml)(model(200_000), 300_000, 'n').includes('class="warn"'));
    assert.ok((0, panelHtml_1.renderPanelHtml)(model(400_000), 300_000, 'n').includes('class="high"'));
});
//# sourceMappingURL=panelHtml.test.js.map