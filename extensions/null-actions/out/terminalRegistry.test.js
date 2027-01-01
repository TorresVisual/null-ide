'use strict';
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = __importDefault(require("node:assert"));
const node_test_1 = require("node:test");
const terminalRegistry_1 = require("./terminalRegistry");
class FakeTerminal {
    name;
    sentTexts = [];
    shown = false;
    constructor(name) {
        this.name = name;
    }
    sendText(text, _addNewLine) { this.sentTexts.push(text); }
    show() { this.shown = true; }
}
class FakeTerminalHost {
    terminals;
    createCount = 0;
    constructor(initial = []) { this.terminals = initial; }
    listTerminals() { return this.terminals; }
    createTerminal(options) {
        this.createCount++;
        const t = new FakeTerminal(options.name);
        this.terminals.push(t);
        return t;
    }
}
(0, node_test_1.test)('dispatch creates exactly one terminal on first call, named after the button label', async () => {
    const host = new FakeTerminalHost();
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('build', 'Build', 'npm run build');
    node_assert_1.default.strictEqual(host.createCount, 1);
    node_assert_1.default.strictEqual(host.terminals[0].name, 'Action: Build');
    node_assert_1.default.deepStrictEqual(host.terminals[0].sentTexts, ['npm run build']);
});
(0, node_test_1.test)('repeated dispatch reuses the cached terminal instead of creating new ones', async () => {
    const host = new FakeTerminalHost();
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('build', 'Build', 'npm run build');
    await registry.dispatch('build', 'Build', 'npm run build');
    await registry.dispatch('build', 'Build', 'npm run build');
    node_assert_1.default.strictEqual(host.createCount, 1);
    node_assert_1.default.strictEqual(host.terminals[0].sentTexts.length, 3);
});
(0, node_test_1.test)('a terminal already present under the button label (simulated extension-host restart / restored persistent session) is adopted, never duplicated', async () => {
    const restored = new FakeTerminal('Action: Build');
    const host = new FakeTerminalHost([restored]);
    const registry = new terminalRegistry_1.TerminalRegistry(host); // fresh instance — no in-memory cache
    await registry.dispatch('build', 'Build', 'npm run build');
    node_assert_1.default.strictEqual(host.createCount, 0, 'must not create a duplicate when a matching terminal already exists');
    node_assert_1.default.strictEqual(host.terminals.length, 1);
    node_assert_1.default.deepStrictEqual(restored.sentTexts, ['npm run build']);
});
(0, node_test_1.test)('changing the button command text does not create a new terminal — identity is keyed by id, not command', async () => {
    const host = new FakeTerminalHost();
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('build', 'Build', 'npm run build');
    await registry.dispatch('build', 'Build', 'npm run build -- --watch');
    node_assert_1.default.strictEqual(host.createCount, 1);
    node_assert_1.default.deepStrictEqual(host.terminals[0].sentTexts, ['npm run build', 'npm run build -- --watch']);
});
(0, node_test_1.test)('renaming the button label mid-session reuses the same terminal — no duplicate, even though the tab keeps showing the old name', async () => {
    const host = new FakeTerminalHost();
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('build', 'Build', 'npm run build');
    await registry.dispatch('build', 'Build (dev)', 'npm run build');
    node_assert_1.default.strictEqual(host.createCount, 1, 'the id-keyed cache must reuse the existing terminal despite the label change');
    node_assert_1.default.strictEqual(host.terminals[0].name, 'Action: Build', 'Terminal.name is read-only after creation — no rename API exists to keep it in sync');
    node_assert_1.default.deepStrictEqual(host.terminals[0].sentTexts, ['npm run build', 'npm run build']);
});
(0, node_test_1.test)('multiple stale terminals sharing the button label: adopts one (the most recent), creates no more', async () => {
    const older = new FakeTerminal('Action: Build');
    const newer = new FakeTerminal('Action: Build');
    const host = new FakeTerminalHost([older, newer]);
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('build', 'Build', 'npm run build');
    node_assert_1.default.strictEqual(host.createCount, 0);
    node_assert_1.default.deepStrictEqual(newer.sentTexts, ['npm run build']);
    node_assert_1.default.deepStrictEqual(older.sentTexts, [], 'the other stale terminal must be left untouched, not closed or written to');
});
(0, node_test_1.test)('a terminal the user closed is not reused — dispatch after removal from the host creates a fresh one', async () => {
    const host = new FakeTerminalHost();
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('build', 'Build', 'npm run build');
    host.terminals = []; // simulate the user closing it
    await registry.dispatch('build', 'Build', 'npm run build');
    node_assert_1.default.strictEqual(host.createCount, 2);
});
(0, node_test_1.test)('different button ids get independent terminals', async () => {
    const host = new FakeTerminalHost();
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('build', 'Build', 'npm run build');
    await registry.dispatch('test', 'Test', 'npm test');
    node_assert_1.default.strictEqual(host.createCount, 2);
    node_assert_1.default.strictEqual(host.terminals[0].name, 'Action: Build');
    node_assert_1.default.strictEqual(host.terminals[1].name, 'Action: Test');
});
(0, node_test_1.test)('focus option shows the terminal after dispatch, absent focus does not', async () => {
    const host = new FakeTerminalHost();
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('build', 'Build', 'npm run build');
    node_assert_1.default.strictEqual(host.terminals[0].shown, false);
    await registry.dispatch('build', 'Build', 'npm run build', { focus: true });
    node_assert_1.default.strictEqual(host.terminals[0].shown, true);
});
// --- run state (shell integration) ---
class IntegratedHost extends FakeTerminalHost {
    executed = [];
    ends = [];
    integrated = true;
    async execute(_t, command) {
        if (!this.integrated) {
            return undefined;
        }
        this.executed.push(command);
        return { exitCode: new Promise(resolve => { this.ends.push(resolve); }) };
    }
}
const flush = () => new Promise(r => setImmediate(r));
(0, node_test_1.test)('with shell integration the command is executed (not sendText) and the button is busy until it ends', async () => {
    const host = new IntegratedHost();
    let t = 1000;
    const registry = new terminalRegistry_1.TerminalRegistry(host, () => t);
    const seen = [];
    registry.onDidChangeState((_id, s) => seen.push(s));
    await registry.dispatch('build', 'Build', 'npm run build');
    node_assert_1.default.deepStrictEqual(host.executed, ['npm run build']);
    node_assert_1.default.deepStrictEqual(host.terminals[0].sentTexts, []);
    node_assert_1.default.strictEqual(registry.isBusy('build'), true);
    t = 13_000;
    host.ends[0](0);
    await flush();
    node_assert_1.default.strictEqual(registry.isBusy('build'), false);
    node_assert_1.default.deepStrictEqual(registry.getState('build'), { kind: 'passed', exitCode: 0, durationMs: 12_000 });
    node_assert_1.default.deepStrictEqual(seen.map(s => s?.kind), ['running', 'passed']);
});
(0, node_test_1.test)('a non-zero exit code is a failure; an unknown one is just "ended"', async () => {
    const host = new IntegratedHost();
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('a', 'A', 'x');
    host.ends[0](2);
    await flush();
    node_assert_1.default.strictEqual(registry.getState('a')?.kind, 'failed');
    await registry.dispatch('a', 'A', 'x');
    host.ends[1](undefined);
    await flush();
    node_assert_1.default.strictEqual(registry.getState('a')?.kind, 'ended');
});
(0, node_test_1.test)('without shell integration it falls back to sendText and never reports state', async () => {
    const host = new IntegratedHost();
    host.integrated = false;
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('build', 'Build', 'npm run build');
    node_assert_1.default.deepStrictEqual(host.terminals[0].sentTexts, ['npm run build']);
    node_assert_1.default.strictEqual(registry.getState('build'), undefined);
    node_assert_1.default.strictEqual(registry.isBusy('build'), false);
});
(0, node_test_1.test)('interrupt sends Ctrl+C without a newline and resolves once the run ends', async () => {
    const host = new IntegratedHost();
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('dev', 'Dev', 'npm run dev');
    const sent = [];
    host.terminals[0].sendText = (text, nl) => { sent.push([text, nl]); };
    let done = false;
    const p = registry.interrupt('dev').then(() => { done = true; });
    await flush();
    node_assert_1.default.deepStrictEqual(sent, [['\x03', false]]);
    node_assert_1.default.strictEqual(done, false);
    host.ends[0](130);
    await p;
    node_assert_1.default.strictEqual(done, true);
});
(0, node_test_1.test)('interrupt gives up after the timeout when the command ignores Ctrl+C', async () => {
    const host = new IntegratedHost();
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('dev', 'Dev', 'npm run dev');
    await registry.interrupt('dev', 10);
    node_assert_1.default.strictEqual(registry.isBusy('dev'), true);
});
(0, node_test_1.test)('a run superseded by a newer one cannot overwrite the newer state when it finally ends', async () => {
    const host = new IntegratedHost();
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('dev', 'Dev', 'npm run dev');
    await registry.dispatch('dev', 'Dev', 'npm run dev'); // "run anyway"
    host.ends[0](1);
    await flush();
    node_assert_1.default.strictEqual(registry.isBusy('dev'), true, 'the newer run is still going');
    host.ends[1](0);
    await flush();
    node_assert_1.default.strictEqual(registry.getState('dev')?.kind, 'passed');
});
class FakeTaskHost extends FakeTerminalHost {
    tasks = [];
    async runTask(label, command, options) {
        let end;
        const exitCode = new Promise(r => { end = r; });
        const rec = { label, command, matcher: options.problemMatcher, end, terminated: false, shown: false };
        this.tasks.push(rec);
        return { exitCode, terminate: () => { rec.terminated = true; end(undefined); }, show: () => { rec.shown = true; } };
    }
}
(0, node_test_1.test)('a button with a problem matcher runs as a task, not in a terminal', async () => {
    const host = new FakeTaskHost();
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('build', 'Build', 'cargo build', { problemMatcher: '$null-rustc' });
    node_assert_1.default.strictEqual(host.createCount, 0);
    node_assert_1.default.deepStrictEqual([host.tasks[0].label, host.tasks[0].command, host.tasks[0].matcher], ['Build', 'cargo build', '$null-rustc']);
    node_assert_1.default.strictEqual(registry.isBusy('build'), true);
    host.tasks[0].end(101);
    await new Promise(r => setImmediate(r));
    node_assert_1.default.strictEqual(registry.getState('build')?.kind, 'failed');
});
(0, node_test_1.test)('task runs restart and show through the task, not a terminal', async () => {
    const host = new FakeTaskHost();
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('build', 'Build', 'cargo build', { problemMatcher: '$null-rustc' });
    await registry.interrupt('build');
    node_assert_1.default.strictEqual(host.tasks[0].terminated, true);
    registry.show('build');
    node_assert_1.default.strictEqual(host.tasks[0].shown, true);
});
(0, node_test_1.test)('without a matcher, or a host that cannot run tasks, dispatch still uses the terminal', async () => {
    const withTasks = new FakeTaskHost();
    await new terminalRegistry_1.TerminalRegistry(withTasks).dispatch('a', 'A', 'echo');
    node_assert_1.default.strictEqual(withTasks.tasks.length, 0);
    node_assert_1.default.strictEqual(withTasks.terminals[0].sentTexts[0], 'echo');
    const plain = new FakeTerminalHost();
    await new terminalRegistry_1.TerminalRegistry(plain).dispatch('a', 'A', 'echo', { problemMatcher: '$tsc' });
    node_assert_1.default.strictEqual(plain.terminals[0].sentTexts[0], 'echo');
});
(0, node_test_1.test)('a task that fails to start clears the running state', async () => {
    const host = new FakeTaskHost();
    host.runTask = async () => { throw new Error('unknown matcher'); };
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await node_assert_1.default.rejects(registry.dispatch('a', 'A', 'x', { problemMatcher: '$nope' }));
    node_assert_1.default.strictEqual(registry.getState('a'), undefined);
});
(0, node_test_1.test)('a throwing shell-integration execute clears the running state and falls back to sendText', async () => {
    class ThrowingHost extends FakeTerminalHost {
        async execute() { throw new Error('terminal disposed'); }
    }
    const host = new ThrowingHost();
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('build', 'Build', 'npm run build');
    node_assert_1.default.strictEqual(registry.isBusy('build'), false);
    node_assert_1.default.deepStrictEqual(host.terminals[0].sentTexts, ['npm run build']);
});
(0, node_test_1.test)('two buttons sharing a label adopt different restored terminals instead of sharing one', async () => {
    const a = new FakeTerminal('Action: Build');
    const b = new FakeTerminal('Action: Build');
    const host = new FakeTerminalHost([a, b]);
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('one', 'Build', 'cmd one');
    await registry.dispatch('two', 'Build', 'cmd two');
    node_assert_1.default.strictEqual(host.createCount, 0);
    node_assert_1.default.deepStrictEqual(b.sentTexts, ['cmd one']);
    node_assert_1.default.deepStrictEqual(a.sentTexts, ['cmd two']);
});
class EnvHost extends FakeTerminalHost {
    created = [];
    createTerminal(options) {
        this.created.push({ name: options.name, env: options.env });
        return super.createTerminal(options);
    }
}
const venv = { label: '.venv', env: { VIRTUAL_ENV: '/p/.venv', PATH: '/p/.venv/bin' } };
(0, node_test_1.test)('a Python environment is given to the new terminal and named in its title', async () => {
    const host = new EnvHost();
    await new terminalRegistry_1.TerminalRegistry(host).dispatch('test', 'Test', 'pytest', { python: venv });
    node_assert_1.default.deepStrictEqual(host.created, [{ name: 'Action: Test (.venv)', env: venv.env }]);
});
(0, node_test_1.test)('a terminal opened without the environment is left open and not reused once a venv exists', async () => {
    const host = new EnvHost();
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('test', 'Test', 'pytest');
    await registry.dispatch('test', 'Test', 'pytest', { python: venv });
    await registry.dispatch('test', 'Test', 'pytest', { python: venv });
    node_assert_1.default.deepStrictEqual(host.terminals.map(t => [t.name, t.sentTexts.length]), [['Action: Test', 1], ['Action: Test (.venv)', 2]]);
});
(0, node_test_1.test)('a terminal of another venv with the same folder name is not reused', async () => {
    const host = new EnvHost();
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    await registry.dispatch('test', 'Test', 'pytest', { python: venv });
    await registry.dispatch('test', 'Test', 'pytest', { python: { label: '.venv', env: { VIRTUAL_ENV: '/q/.venv', PATH: '/q/.venv/bin' } } });
    node_assert_1.default.strictEqual(host.created.length, 2);
});
(0, node_test_1.test)('a restored terminal titled with the venv is adopted after a reload', async () => {
    const restored = new FakeTerminal('Action: Test (.venv)');
    const host = new EnvHost([restored]);
    await new terminalRegistry_1.TerminalRegistry(host).dispatch('test', 'Test', 'pytest', { python: venv });
    node_assert_1.default.strictEqual(host.created.length, 0);
    node_assert_1.default.deepStrictEqual(restored.sentTexts, ['pytest']);
});
(0, node_test_1.test)('a problem-matcher task receives the environment', async () => {
    let seen;
    const host = new EnvHost();
    host.runTask = async (_label, _command, options) => {
        seen = options.env;
        return { exitCode: Promise.resolve(0), terminate() { }, show() { } };
    };
    await new terminalRegistry_1.TerminalRegistry(host).dispatch('test', 'Test', 'pytest', { python: venv, problemMatcher: '$python' });
    node_assert_1.default.deepStrictEqual(seen, venv.env);
});
(0, node_test_1.test)('a third venv does not adopt a terminal that was opened for another one', async () => {
    const host = new EnvHost();
    const registry = new terminalRegistry_1.TerminalRegistry(host);
    const env = (root) => ({ python: { label: '.venv', env: { VIRTUAL_ENV: `${root}/.venv` } } });
    for (const root of ['/a', '/b', '/a', '/c']) {
        await registry.dispatch('test', 'Test', 'pytest', env(root));
    }
    node_assert_1.default.deepStrictEqual(host.created.map(c => c.env?.VIRTUAL_ENV), ['/a/.venv', '/b/.venv', '/c/.venv']);
});
//# sourceMappingURL=terminalRegistry.test.js.map