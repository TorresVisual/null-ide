// Large-file benchmark for the editor (#22). Starts an installed Null IDE with a throwaway
// profile and drives it over the Chrome DevTools Protocol. Windows open while it runs.
//
// Usage: node scripts/bench-editor.mjs [--app <Null.exe>] [--only <file>] [--variant null|bare] [--runs <n>] [--out <json>] [--set '<settings json>']
//   null: the app as shipped. bare: the same without Null's built-in extensions and editor extras.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { removeDir } from './windows-smoke.mjs';

export const FIXTURES = [
	{ name: 'lines-100.ts', lines: 100 },
	{ name: 'lines-10k.ts', lines: 10_000 },
	{ name: 'lines-100k.ts', lines: 100_000 },
	{ name: 'lines-400k.ts', lines: 400_000 }, // over VS Code's 300k-line large-file limit
	{ name: 'long-line-5mb.json', bytes: 5_000_000 },
];

/** TypeScript with `lines` lines, or one line of JSON of about `bytes` characters. */
export function fixtureText({ lines, bytes, marker }) {
	if (bytes) {
		const items = [];
		let size = JSON.stringify({ marker, items }).length;
		for (let id = 0; size < bytes; id++) {
			const item = { id, name: `item-${id}`, on: id % 2 === 0 };
			items.push(item);
			size += JSON.stringify(item).length + 1;
		}
		return JSON.stringify({ marker, items });
	}
	const out = [`// ${marker}`];
	for (let i = 1; out.length < lines; i++) {
		if (i % 50 === 1 && out.length + 3 <= lines) {
			out.push('/* block comment', `   section ${i}`, '*/');
		} else {
			out.push(`export const value${i} = { id: ${i}, name: \`item-${i}\` };`);
		}
	}
	return out.join('\n');
}

export function summarize(values) {
	const sorted = [...values].sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	return {
		median: sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
		p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
	};
}

export function toMarkdown(results) {
	const ms = value => value === undefined || value === null ? '-'
		: typeof value === 'number' ? String(Math.round(value))
			: `${Math.round(value.median)} / ${Math.round(value.p95)}`;
	const rows = results.map(r => `| ${[r.file, r.variant, ms(r.openMs), ms(r.typeMs), ms(r.cursorMs), ms(r.scrollMs), ms(r.endMs), ms(r.memoryMb)].join(' | ')} |`);
	return [
		'| File | Variant | Open ms | Type ms (median / p95) | Cursor ms | Scroll ms | Jump to end ms | Memory MB |',
		'| --- | --- | --- | --- | --- | --- | --- | --- |',
		...rows,
	].join('\n') + '\n';
}

// ---------------------------------------------------------------------------------------------

const BARE_SETTINGS = {
	'editor.stickyScroll.enabled': false,
	'editor.bracketPairColorization.enabled': false,
	'editor.guides.bracketPairs': false,
	'editor.smoothScrolling': false,
	'editor.inlayHints.enabled': 'off',
	'editor.renderWhitespace': 'selection',
};

const BASE_SETTINGS = {
	'workbench.startupEditor': 'none',
	'window.restoreWindows': 'none',
	'extensions.autoCheckUpdates': false,
	'extensions.autoUpdate': false,
	'update.mode': 'none',
	'null.discord.enabled': false, // would reach the user's running Discord
	'files.autoSave': 'afterDelay', // Null's default, kept for both variants
};

function nullExtensionIds(exe) {
	const root = join(dirname(exe), 'resources', 'app', 'extensions');
	return readdirSync(root).filter(name => name.startsWith('null-')).map(name => `null.${name}`);
}

async function until(what, probe, timeoutMs) {
	const deadline = Date.now() + timeoutMs;
	for (;;) {
		const value = await probe();
		if (value) return value;
		if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
		await sleep(100);
	}
}

async function connect(url) {
	const socket = new WebSocket(url);
	await new Promise((ok, fail) => { socket.onopen = ok; socket.onerror = fail; });
	const pending = new Map();
	let nextId = 0;
	socket.onmessage = event => {
		const message = JSON.parse(event.data);
		const waiting = pending.get(message.id);
		if (!waiting) return;
		pending.delete(message.id);
		if (message.error) waiting.fail(new Error(message.error.message));
		else waiting.ok(message.result);
	};
	const send = (method, params = {}) => new Promise((ok, fail) => {
		const id = ++nextId;
		// Input sent to a hidden window is never acknowledged.
		const limit = setTimeout(() => fail(new Error(`${method} got no answer; keep the window visible and the display on`)), 150_000);
		pending.set(id, {
			ok: value => { clearTimeout(limit); ok(value); },
			fail: error => { clearTimeout(limit); fail(error); },
		});
		socket.send(JSON.stringify({ id, method, params }));
	});
	const evaluate = async expression => {
		const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
		if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
		return result.value;
	};
	return { send, evaluate, close: () => socket.close() };
}

const KEYS = {
	Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
	Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 },
	ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 },
	ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 },
	End: { key: 'End', code: 'End', windowsVirtualKeyCode: 35 },
	p: { key: 'p', code: 'KeyP', windowsVirtualKeyCode: 80 },
	a: { key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65 },
	f: { key: 'f', code: 'KeyF', windowsVirtualKeyCode: 70 },
	Home: { key: 'Home', code: 'Home', windowsVirtualKeyCode: 36 },
	y: { key: 'y', code: 'KeyY', windowsVirtualKeyCode: 89 },
	z: { key: 'z', code: 'KeyZ', windowsVirtualKeyCode: 90 },
	x: { key: 'x', code: 'KeyX', windowsVirtualKeyCode: 88, text: 'x' },
};
const CTRL = 2;

async function press(cdp, name, modifiers = 0) {
	const key = { ...KEYS[name], modifiers };
	await cdp.send('Input.dispatchKeyEvent', { type: key.text && !modifiers ? 'keyDown' : 'rawKeyDown', ...key });
	await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key, text: undefined });
}

// Lines 2-4 of a line fixture are a block comment; line 5 is the first one with code.
async function toCodeLine(cdp) {
	for (let i = 0; i < 4; i++) await press(cdp, 'ArrowDown');
}

const EDITOR = `document.querySelector('.part.editor .monaco-editor')`;

/** Time from the next `event` in the page until `selector` of the editor changed and the window is idle. */
async function latency(cdp, event, selector, act, watch = { subtree: true, childList: true, attributes: true, characterData: true }) {
	await cdp.evaluate(`(() => {
		const target = ${EDITOR}.querySelector('${selector}');
		window.__latency = new Promise(done => {
			let start;
			const finish = value => { observer.disconnect(); clearTimeout(limit); done(value); };
			const observer = new MutationObserver(() => {
				if (start === undefined) return;
				observer.disconnect();
				// Done once the window has drawn and has time to spare again, so that work which
				// follows the first repaint counts too.
				const end = () => finish(performance.now() - start);
				requestAnimationFrame(() => setTimeout(() => requestIdleCallback(end, { timeout: 30000 })));
			});
			const limit = setTimeout(() => finish(10000), 10000);
			window.addEventListener('${event}', () => { start = performance.now(); }, { capture: true, once: true });
			observer.observe(target, ${JSON.stringify(watch)});
		});
	})()`);
	await act();
	return cdp.evaluate('window.__latency');
}

async function repeat(count, measure) {
	const values = [];
	const deadline = Date.now() + 30_000; // fewer samples when each one is slow
	for (let i = 0; i < count && Date.now() < deadline; i++) {
		values.push(await measure());
		await sleep(50);
	}
	return summarize(values);
}

function memoryMb(rootPid) {
	const script = `$all = Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,PrivatePageCount
$ids = @(${rootPid}); do { $new = @($all | Where-Object { $ids -contains $_.ParentProcessId -and $ids -notcontains $_.ProcessId } | ForEach-Object ProcessId); $ids += $new } while ($new.Count)
($all | Where-Object { $ids -contains $_.ProcessId } | Measure-Object PrivatePageCount -Sum).Sum`;
	return Number(execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' })) / 1024 / 1024;
}

const visibleText = `(${EDITOR}?.querySelector('.view-lines')?.textContent ?? '').replace(/\\u00a0/g, ' ')`;

async function measureFile(exe, fixture, variant, overrides) {
	const started = Date.now();
	const step = text => console.error(`${fixture.name} ${variant} +${Math.round((Date.now() - started) / 1000)}s ${text}`);
	const work = mkdtempSync(join(tmpdir(), 'null-bench-'));
	// Portable mode keeps the profile here and leaves the user's jump list alone.
	const portable = join(work, 'portable');
	const project = join(work, 'project');
	const home = join(work, 'home');
	for (const dir of [join(portable, 'user-data', 'User'), project, join(home, 'AppData', 'Roaming'), join(home, 'AppData', 'Local')]) {
		mkdirSync(dir, { recursive: true });
	}
	writeFileSync(join(portable, 'user-data', 'User', 'settings.json'),
		JSON.stringify({ ...BASE_SETTINGS, ...(variant === 'bare' ? BARE_SETTINGS : {}), ...overrides }, null, '\t'));
	const marker = `MARK-${fixture.name}`;
	const file = join(project, fixture.name);
	writeFileSync(file, fixtureText({ ...fixture, marker }));

	const env = Object.fromEntries(Object.entries(process.env)
		.filter(([key]) => key !== 'ELECTRON_RUN_AS_NODE' && !key.startsWith('VSCODE_')));
	Object.assign(env, {
		VSCODE_PORTABLE: portable,
		USERPROFILE: home,
		APPDATA: join(home, 'AppData', 'Roaming'),
		LOCALAPPDATA: join(home, 'AppData', 'Local'),
	});
	const child = spawn(exe, [
		project, // first: an unknown Chromium switch swallows the argument after it
		'--remote-debugging-port=0',
		'--disable-workspace-trust', // Restricted Mode would keep extensions from activating
		'--disable-features=CalculateNativeWinOcclusion',
		'--disable-background-timer-throttling',
		'--disable-renderer-backgrounding',
		...(variant === 'bare' ? nullExtensionIds(exe).flatMap(id => ['--disable-extension', id]) : []),
	], { env, stdio: 'ignore' });

	let cdp;
	try {
		const portFile = join(portable, 'user-data', 'DevToolsActivePort');
		const port = await until('the debugging port', () => existsSync(portFile) && readFileSync(portFile, 'utf8').split('\n')[0], 60_000);
		const page = await until('the workbench page', async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json())
			.find(target => target.type === 'page' && target.url.includes('workbench')), 60_000);
		cdp = await connect(page.webSocketDebuggerUrl);
		await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
		await until('the workbench', () => cdp.evaluate(`!!document.querySelector('.monaco-workbench .part.statusbar')`), 60_000);
		await sleep(10_000); // extensions activate and settle

		await press(cdp, 'p', CTRL);
		await until('quick open', () => cdp.evaluate(`!!document.querySelector('.quick-input-widget input:focus')`), 10_000);
		await cdp.send('Input.insertText', { text: file });
		await until('the file in quick open', () => cdp.evaluate(`[...document.querySelectorAll('.quick-input-list .monaco-list-row')].some(row => row.textContent.includes('${fixture.name}'))`), 20_000);
		await cdp.evaluate(`window.__open = new Promise(done => {
			window.addEventListener('keydown', () => {
				const start = performance.now();
				const poll = () => ${visibleText}.includes('${marker}') ? done(performance.now() - start)
					: performance.now() - start > 120000 ? done(null) : setTimeout(poll, 5);
				poll();
			}, { capture: true, once: true });
		}), true`);
		await press(cdp, 'Enter');
		const openMs = await cdp.evaluate('window.__open');
		if (openMs === null) throw new Error('the file did not open');
		step(`opened in ${Math.round(openMs)} ms`);
		await sleep(5000); // tokenization, folding and providers

		const hidden = await cdp.evaluate(`document.visibilityState !== 'visible'`);
		// An opened block comment must recolour the lines below it, and undo must restore them.
		let comment = null;
		if (!fixture.bytes) {
			const colour = `[...${EDITOR}.querySelectorAll('.view-line span span')].find(span => span.textContent.includes('value7'))?.className`;
			const before = await cdp.evaluate(colour);
			await toCodeLine(cdp);
			await press(cdp, 'Home');
			await cdp.send('Input.insertText', { text: '/*' });
			// Background tokenization takes its time on large files.
			let inside = before;
			for (let i = 0; i < 20 && inside === before; i++) {
				await sleep(500);
				inside = await cdp.evaluate(colour);
			}
			await press(cdp, 'z', CTRL);
			await sleep(2000);
			const after = await cdp.evaluate(colour);
			comment = { recoloured: before !== inside, restored: before === after };
			await press(cdp, 'Home', CTRL);
		}
		if (!fixture.bytes) await toCodeLine(cdp);
		await press(cdp, fixture.bytes ? 'Home' : 'End');
		await sleep(500);
		const typeMs = await repeat(30, () => latency(cdp, 'keydown', '.view-lines', () => press(cdp, 'x')));
		step(`typing ${JSON.stringify(typeMs)}`);
		const typed = await cdp.evaluate(`${visibleText}.includes('xxxxxxxxxx')`);
		await press(cdp, 'Escape');
		for (let i = 0; i < 40; i++) await press(cdp, 'z', CTRL);
		await sleep(1000);
		const undone = await cdp.evaluate(`!${visibleText}.includes('xxxxxxxxxx') && ${visibleText}.includes('${marker}')`);
		for (let i = 0; i < 40; i++) await press(cdp, 'y', CTRL);
		await sleep(1000);
		const redone = await cdp.evaluate(`${visibleText}.includes('xxxxxxxxxx')`);
		for (let i = 0; i < 40; i++) await press(cdp, 'z', CTRL);
		await sleep(1000);

		const cursorMs = await repeat(20, () => latency(cdp, 'keydown', '.cursors-layer', () => press(cdp, fixture.bytes ? 'ArrowRight' : 'ArrowDown')));
		step(`cursor ${JSON.stringify(cursorMs)}`);
		if (fixture.bytes) await press(cdp, 'Home');
		const box = await cdp.evaluate(`(() => { const r = ${EDITOR}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
		const wheel = fixture.bytes ? { deltaX: 600, deltaY: 0 } : { deltaX: 0, deltaY: 600 };
		const scrollMs = await repeat(20, () => latency(cdp, 'wheel', fixture.bytes ? '.lines-content' : '.view-lines',
			() => cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', ...box, ...wheel }),
			fixture.bytes ? { attributes: true } : undefined));
		step(`scroll ${JSON.stringify(scrollMs)}`);
		const endMs = await latency(cdp, 'keydown', '.view-lines', () => press(cdp, 'End', CTRL));

		await press(cdp, 'a', CTRL);
		let selected = false;
		for (let i = 0; i < 20 && !selected; i++) {
			await sleep(500);
			selected = await cdp.evaluate(`/selected/.test(document.querySelector('.part.statusbar').textContent)`);
		}
		await press(cdp, 'f', CTRL);
		await until('the find box', () => cdp.evaluate(`!!document.querySelector('.find-widget.visible textarea, .find-widget.visible input')`), 10_000);
		await cdp.evaluate(`(document.querySelector('.find-widget.visible .find-part textarea, .find-widget.visible .find-part input')).select()`);
		await cdp.send('Input.insertText', { text: marker });
		await sleep(3000);
		const found = await cdp.evaluate(`document.querySelector('.find-widget .matchesCount')?.textContent ?? null`);
		const stayedVisible = !hidden && await cdp.evaluate(`document.visibilityState === 'visible'`);
		return {
			file: fixture.name, variant, openMs, typeMs, cursorMs, scrollMs, endMs,
			memoryMb: memoryMb(child.pid), typed, undone, redone, comment, selected, found, stayedVisible,
		};
	} finally {
		cdp?.close();
		spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f']);
		await removeDir(work);
	}
}

async function main() {
	const { values } = parseArgs({
		options: {
			app: { type: 'string', default: join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Null IDE', 'Null.exe') },
			only: { type: 'string' },
			variant: { type: 'string' },
			runs: { type: 'string', default: '1' },
			out: { type: 'string' },
			set: { type: 'string', default: '{}' },
		},
	});
	const exe = resolve(values.app);
	if (!existsSync(exe)) throw new Error(`no app at ${exe}; pass --app`);
	const results = [];
	for (const fixture of FIXTURES.filter(f => !values.only || f.name === values.only)) {
		for (const variant of values.variant ? [values.variant] : ['null', 'bare']) {
			for (let run = 0; run < Number(values.runs); run++) {
				const result = await measureFile(exe, fixture, variant, JSON.parse(values.set));
				results.push(result);
				console.log(JSON.stringify(result));
				if (values.out) writeFileSync(values.out, JSON.stringify(results, null, '\t'));
			}
		}
	}
	console.log(`\n${toMarkdown(results)}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
	await main();
}
