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
function assistant(opts = {}) {
    return {
        type: 'assistant',
        sessionId: 's1',
        isSidechain: opts.side ?? false,
        message: {
            id: opts.id ?? 'm' + Math.random(),
            model: opts.model ?? 'claude-sonnet-5-5',
            usage: opts.usage ?? { input_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 0 },
        },
    };
}
const SETTINGS = { windowSize: 'auto', warnTokens: 150_000, highTokens: 300_000 };
(0, node_test_1.test)('readUsage sums input, cache and output tokens of the last assistant record', () => {
    const u = (0, claudeContext_1.readUsage)([
        assistant({ usage: { input_tokens: 1, output_tokens: 1 } }),
        assistant({ usage: { input_tokens: 4, cache_creation_input_tokens: 4733, cache_read_input_tokens: 47392, output_tokens: 857 } }),
    ]);
    assert.equal(u?.tokens, 52986);
    assert.equal(u?.model, 'claude-sonnet-5-5');
    assert.equal(u?.sessionId, 's1');
});
(0, node_test_1.test)('readUsage ignores sidechain and synthetic records', () => {
    const u = (0, claudeContext_1.readUsage)([
        assistant({ usage: { input_tokens: 1000 } }),
        assistant({ model: '<synthetic>', usage: { input_tokens: 0, output_tokens: 0 } }),
        assistant({ side: true, usage: { input_tokens: 99 } }),
    ]);
    assert.equal(u?.tokens, 1000);
});
(0, node_test_1.test)('readUsage uses the last record of a streamed message', () => {
    const u = (0, claudeContext_1.readUsage)([
        assistant({ id: 'x', usage: { input_tokens: 10, output_tokens: 1 } }),
        assistant({ id: 'x', usage: { input_tokens: 10, output_tokens: 857 } }),
    ]);
    assert.equal(u?.tokens, 867);
});
(0, node_test_1.test)('readUsage is unknown after a compact boundary', () => {
    const real = assistant({ usage: { input_tokens: 500 } });
    assert.equal((0, claudeContext_1.readUsage)([real, { type: 'system', subtype: 'compact_boundary' }]), undefined);
    assert.equal((0, claudeContext_1.readUsage)([real, { type: 'system', subtype: 'compact_boundary' }, assistant({ usage: { input_tokens: 7 } })])?.tokens, 7);
});
(0, node_test_1.test)('readUsage continues from previous', () => {
    const prev = { sessionId: 's', model: 'm', tokens: 42 };
    assert.equal((0, claudeContext_1.readUsage)([], prev), prev);
    assert.equal((0, claudeContext_1.readUsage)([{ type: 'user' }], prev), prev);
});
(0, node_test_1.test)('latestTitle prefers the last custom-title, falls back to ai-title', () => {
    assert.equal((0, claudeContext_1.latestTitle)([
        { type: 'ai-title', aiTitle: 'A' }, { type: 'custom-title', customTitle: 'C' }, { type: 'ai-title', aiTitle: 'B' },
    ]), 'C');
    assert.equal((0, claudeContext_1.latestTitle)([{ type: 'ai-title', aiTitle: 'A' }, { type: 'ai-title', aiTitle: 'B' }]), 'B');
    assert.equal((0, claudeContext_1.latestTitle)([{ type: 'user' }]), undefined);
    assert.equal((0, claudeContext_1.latestTitle)([{ type: 'user' }], 'old'), 'old');
});
(0, node_test_1.test)('windowFor', () => {
    for (const m of ['claude-sonnet-5-5', 'claude-opus-5', 'claude-opus-5-5', 'claude-haiku-5-5']) {
        assert.equal((0, claudeContext_1.windowFor)(m, 10, 'auto'), 1_000_000, m);
    }
    assert.equal((0, claudeContext_1.windowFor)('claude-3-5-sonnet-20241022', 10, 'auto'), 200_000);
    assert.equal((0, claudeContext_1.windowFor)('x', 10, 'auto'), 200_000);
    assert.equal((0, claudeContext_1.windowFor)('x', 250_000, 'auto'), 1_000_000);
    assert.equal((0, claudeContext_1.windowFor)('claude-sonnet-5-5', 10, 500000), 500000);
});
(0, node_test_1.test)('bucket thresholds', () => {
    assert.equal((0, claudeContext_1.bucket)(149_999, 150_000, 300_000), 'ok');
    assert.equal((0, claudeContext_1.bucket)(150_000, 150_000, 300_000), 'warn');
    assert.equal((0, claudeContext_1.bucket)(299_999, 150_000, 300_000), 'warn');
    assert.equal((0, claudeContext_1.bucket)(300_000, 150_000, 300_000), 'high');
});
(0, node_test_1.test)('formatTokens', () => {
    assert.equal((0, claudeContext_1.formatTokens)(812), '812');
    assert.equal((0, claudeContext_1.formatTokens)(46_300), '46.3k');
    assert.equal((0, claudeContext_1.formatTokens)(200_000), '200k');
    assert.equal((0, claudeContext_1.formatTokens)(1_000_000), '1.0M');
});
(0, node_test_1.test)('formatContext', () => {
    const m = (0, claudeContext_1.buildModel)({ sessionId: 's', model: 'claude-sonnet-5-5', tokens: 100_200 }, 'T', SETTINGS);
    assert.equal((0, claudeContext_1.formatContext)(m), '100.2k / 1.0M (10%)');
    assert.equal((0, claudeContext_1.formatContext)(undefined), '—');
});
(0, node_test_1.test)('barGlyphs', () => {
    assert.equal((0, claudeContext_1.barGlyphs)(10), '▰▱▱▱▱▱▱▱▱▱');
    assert.equal((0, claudeContext_1.barGlyphs)(0), '▱'.repeat(10));
    assert.equal((0, claudeContext_1.barGlyphs)(100), '▰'.repeat(10));
    assert.equal((0, claudeContext_1.barGlyphs)(150), '▰'.repeat(10));
});
(0, node_test_1.test)('buildModel returns undefined for unknown usage and clamps pct', () => {
    assert.equal((0, claudeContext_1.buildModel)(undefined, 'T', SETTINGS), undefined);
    const m = (0, claudeContext_1.buildModel)({ sessionId: 's', model: 'x', tokens: 5 }, 'T', { ...SETTINGS, windowSize: 1 });
    assert.equal(m?.pct, 100);
    assert.equal(m?.bucket, 'ok');
});
function sess(title, mtimeMs = 1) {
    return { sessionId: title ?? 'untitled' + mtimeMs, file: 'f', title, mtimeMs };
}
(0, node_test_1.test)('matchSession by equality for short titles', () => {
    const a = sess('Null-database');
    assert.equal((0, claudeContext_1.matchSession)('Null-database', [sess('Other'), a]), a);
    const b = sess('x'.repeat(25));
    assert.equal((0, claudeContext_1.matchSession)('x'.repeat(25), [b]), b);
});
(0, node_test_1.test)('matchSession matches an ellipsis label to a longer title only', () => {
    const long = sess('Null accounts causing recurring issue');
    assert.equal((0, claudeContext_1.matchSession)('Null accounts causing re…', [long]), long);
    const equalLength = sess('Null accounts causing re');
    assert.equal((0, claudeContext_1.matchSession)('Null accounts causing re…', [equalLength]), undefined);
});
(0, node_test_1.test)('matchSession matches untitled sessions with Claude Code', () => {
    const u = sess(undefined);
    assert.equal((0, claudeContext_1.matchSession)('Claude Code', [sess('Other'), u]), u);
});
(0, node_test_1.test)('matchSession ties go to the newest, no match is undefined', () => {
    const old = sess('Same', 1), fresh = sess('Same', 9);
    assert.equal((0, claudeContext_1.matchSession)('Same', [fresh, old]), fresh);
    assert.equal((0, claudeContext_1.matchSession)('Nope', [old]), undefined);
});
(0, node_test_1.test)('matchSession matches a title whose 24th unit splits an emoji', () => {
    const title = 'a'.repeat(23) + '😀' + 'tail';
    const label = title.substring(0, 24) + '…';
    const s = sess(title);
    assert.equal((0, claudeContext_1.matchSession)(label, [s]), s);
});
(0, node_test_1.test)('iconKey pairs the bucket with the ring fill in quarters', () => {
    const m = (pct, b) => ({ title: '', tokens: 0, window: 0, pct, bucket: b, model: '' });
    assert.equal((0, claudeContext_1.iconKey)(undefined), 'unknown');
    assert.equal((0, claudeContext_1.iconKey)(m(0, 'ok')), 'ok.0');
    assert.equal((0, claudeContext_1.iconKey)(m(12, 'ok')), 'ok.0');
    assert.equal((0, claudeContext_1.iconKey)(m(13, 'ok')), 'ok.1');
    assert.equal((0, claudeContext_1.iconKey)(m(50, 'warn')), 'warn.2');
    assert.equal((0, claudeContext_1.iconKey)(m(88, 'high')), 'high.4');
    assert.equal((0, claudeContext_1.iconKey)(m(100, 'high')), 'high.4');
});
//# sourceMappingURL=claudeContext.test.js.map