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
const changes_1 = require("./changes");
function cmd(id, startedAt, endedAt, extra = {}) {
    return { id, command: id, startedAt, endedAt, status: endedAt === undefined ? 'running' : 'ok', output: '', ...extra };
}
(0, node_test_1.test)('lists the files that changed while the command ran, once each', () => {
    const log = new changes_1.ChangeLog(0);
    log.add('/w/before', false, 500);
    log.add('/w/a', false, 1500);
    log.add('/w/a', false, 1600);
    log.add('/w/gone', true, 1700);
    log.add('/w/late', false, 2400); // watcher events arrive late
    log.add('/w/after', false, 9000);
    const c = cmd('a', 1000, 2000);
    assert.deepEqual((0, changes_1.filesFor)(c, [c], log, 10_000), {
        known: true, source: 'watcher', more: 0, shared: false,
        files: [{ path: '/w/a', deleted: false }, { path: '/w/gone', deleted: true }, { path: '/w/late', deleted: false }],
    });
});
(0, node_test_1.test)('the late-event margin ends where the next command starts', () => {
    const log = new changes_1.ChangeLog(0);
    log.add('/w/b', false, 2400);
    const a = cmd('a', 1000, 2000);
    const b = cmd('b', 2100, 3000);
    const of = (c) => (0, changes_1.filesFor)(c, [a, b], log, 9000).files.length;
    assert.deepEqual([of(a), of(b)], [0, 1]);
});
(0, node_test_1.test)("Claude Code's own list wins, even without a watcher", () => {
    const c = cmd('a', 1, 2, { claudeFiles: { files: ['/w/a'], deleted: ['/w/d'], more: 3 } });
    assert.deepEqual((0, changes_1.filesFor)(c, [c], undefined, 9), {
        known: true, source: 'claude', more: 3, shared: false,
        files: [{ path: '/w/a', deleted: false }, { path: '/w/d', deleted: true }],
    });
});
(0, node_test_1.test)('says so when the files cannot be told reliably', () => {
    const log = new changes_1.ChangeLog(1000);
    const unknown = (c, all = [c], watched = log) => {
        const r = (0, changes_1.filesFor)(c, all, watched ?? undefined, 20_000);
        assert.equal(r.known, false, c.id);
        return r.known ? '' : r.reason;
    };
    assert.match(unknown(cmd('early', 500, 2000)), /before this window/);
    assert.match(unknown(cmd('bg', 2000, 2100, { status: 'background' })), /background/);
    assert.match(unknown(cmd('lost', 2000, undefined, { status: 'noResult' })), /no result/);
    assert.match(unknown(cmd('nowatch', 2000, 3000), undefined, null), /not watched/);
    const a = cmd('a', 2000, 4000);
    const b = cmd('b', 3000, 5000);
    assert.match(unknown(a, [a, b]), /same time/);
    assert.match(unknown(b, [a, b]), /same time/);
    const run = cmd('run', 3000, undefined);
    assert.match(unknown(run, [cmd('long', 2000, undefined), run]), /same time/);
});
(0, node_test_1.test)('once old changes are dropped, earlier commands become unknown', () => {
    const log = new changes_1.ChangeLog(0, 2);
    for (const at of [100, 200, 300])
        log.add('/w/' + at, false, at);
    const c = cmd('a', 50, 250);
    assert.equal((0, changes_1.filesFor)(c, [c], log, 9000).known, false);
    const d = cmd('b', 250, 350);
    assert.equal((0, changes_1.filesFor)(d, [d], log, 9000).known, true);
});
(0, node_test_1.test)("a file Claude edited itself during the command is not put on the command", () => {
    const log = new changes_1.ChangeLog(0);
    log.add('/w/a', false, 1500);
    log.add('/w/edited', false, 2200);
    const c = cmd('a', 1000, 2000);
    const r = (0, changes_1.filesFor)(c, [c], log, 9000, [{ path: '/w/edited', at: 2100 }]);
    assert.deepEqual(r.known && r.files.map(f => f.path), ['/w/a']);
});
(0, node_test_1.test)('says when a background command may have made some of the changes', () => {
    const log = new changes_1.ChangeLog(0);
    const bg = cmd('bg', 1000, 1100, { status: 'background' });
    const later = cmd('ls', 5000, 6000);
    const before = cmd('x', 100, 200);
    const of = (c) => { const r = (0, changes_1.filesFor)(c, [before, bg, later], log, 9000); return r.known && r.shared; };
    assert.deepEqual([of(later), of(before)], [true, false]);
});
(0, node_test_1.test)('a command without a result for over ten minutes is not given later changes', () => {
    const c = cmd('a', 1000, undefined);
    assert.equal((0, changes_1.filesFor)(c, [c], new changes_1.ChangeLog(0), 1000 + 9 * 60_000).known, true);
    assert.equal((0, changes_1.filesFor)(c, [c], new changes_1.ChangeLog(0), 1000 + 11 * 60_000).known, false);
});
//# sourceMappingURL=changes.test.js.map