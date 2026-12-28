import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { checkStart, removeDir } from './windows-smoke.mjs';

const work = mkdtempSync(join(tmpdir(), 'smoke-test-'));
after(() => rmSync(work, { recursive: true, force: true, maxRetries: 5 }));

const HOST_STARTED = '2026-01-01 00:00:00.000 [info] Extension host with pid 1 started\n';

// A stand-in for null.exe: writes the given log files under --logsPath, then stays up or exits.
let apps = 0;
function fakeApp({ logs = {}, exit = false }) {
	const script = join(work, `app${apps++}.cjs`);
	writeFileSync(script, `
		const fs = require('node:fs'), path = require('node:path');
		const root = process.argv[process.argv.indexOf('--logsPath') + 1];
		for (const [name, text] of Object.entries(${JSON.stringify(logs)})) {
			fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
			fs.writeFileSync(path.join(root, name), text);
		}
		${exit ? '' : 'setInterval(() => {}, 1000);'}
	`);
	return [process.execPath, script];
}

const check = app => checkStart(app, { timeoutMs: 3000, settleMs: 300 });

test('passes when the extension host starts and the app stays up', async () => {
	await check(fakeApp({ logs: { 'window1/exthost/exthost.log': HOST_STARTED } }));
});

test('fails when only the main process logs, as with a blank window', async () => {
	await assert.rejects(check(fakeApp({ logs: { 'main.log': 'update#setState idle\n' } })), /did not come up/);
});

test('fails when the app exits during startup', async () => {
	await assert.rejects(check(fakeApp({ logs: { 'window1/exthost/exthost.log': HOST_STARTED }, exit: true })), /exited/);
});

test('fails when an extension fails to activate', async () => {
	const log = HOST_STARTED + "[error] Activating extension 'null.null-env' failed due to an error:\n";
	await assert.rejects(check(fakeApp({ logs: { 'window1/exthost/exthost.log': log } })), /null\.null-env/);
});

// Windows cannot delete a process's working directory, as with files the killed app still holds.
function holdDir(ms) {
	const dir = join(work, `held${apps++}`);
	mkdirSync(dir);
	const holder = spawn(process.execPath, ['-e', `setTimeout(() => {}, ${ms})`], { cwd: dir, stdio: 'ignore' });
	return { dir, holder };
}

const windowsOnly = { skip: process.platform !== 'win32' };

test('removes a folder once the process holding it is gone', windowsOnly, async () => {
	const { dir } = holdDir(1500);
	await sleep(200);
	await removeDir(dir, { retryMs: 100, timeoutMs: 10_000 });
	assert.equal(existsSync(dir), false);
});

test('only warns when a folder stays locked, so a good build does not fail', windowsOnly, async () => {
	const { dir, holder } = holdDir(60_000);
	await sleep(200);
	try {
		await removeDir(dir, { retryMs: 100, timeoutMs: 500 });
		assert.equal(existsSync(dir), true);
	} finally {
		holder.kill();
	}
});
