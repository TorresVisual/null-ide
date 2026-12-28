// Smoke test for the Windows zip (#207); runs in the build-windows CI job.
// Usage: node windows-smoke.mjs <zip>
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

function readLogs(dir) {
	if (!existsSync(dir)) return [];
	return readdirSync(dir, { recursive: true })
		.filter(name => name.endsWith('.log'))
		.map(name => readFileSync(join(dir, name), 'utf8'));
}

// The main process logs even when the window stays blank; this line needs a loaded workbench.
const isUp = logs => logs.some(text => /Extension host with pid \d+ started/.test(text));

function killTree(child) {
	if (child.exitCode !== null) return;
	if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f']);
	else child.kill('SIGKILL');
}

// Killed processes release their files late, and a leftover temp folder is no reason to fail.
export async function removeDir(dir, { retryMs = 500, timeoutMs = 30_000 } = {}) {
	const deadline = Date.now() + timeoutMs;
	for (;;) {
		try {
			// rmSync's own maxRetries gave up at once on EPERM in CI.
			rmSync(dir, { recursive: true, force: true });
			return;
		} catch (error) {
			if (Date.now() > deadline) {
				console.warn(`smoke: could not remove ${dir}: ${error.message}`);
				return;
			}
			await sleep(retryMs);
		}
	}
}

/** Starts `command` with a throwaway profile; throws unless the app comes up and stays up. */
export async function checkStart(command, { timeoutMs = 90_000, settleMs = 25_000 } = {}) {
	const work = mkdtempSync(join(tmpdir(), 'null-smoke-'));
	const logsDir = join(work, 'logs');
	mkdirSync(join(work, 'project'));

	// Set when this runs from an editor's terminal; they would make the app start as plain Node.
	const env = Object.fromEntries(Object.entries(process.env)
		.filter(([key]) => key !== 'ELECTRON_RUN_AS_NODE' && !key.startsWith('VSCODE_')));
	const [exe, ...args] = command;
	const child = spawn(exe, [...args,
		'--user-data-dir', join(work, 'data'),
		'--extensions-dir', join(work, 'extensions'),
		'--logsPath', logsDir,
		'--disable-workspace-trust', // untrusted folders keep most extensions from activating
		'--disable-gpu',
		join(work, 'project'),
	], { env, stdio: 'inherit' });

	let spawnError;
	child.on('error', error => { spawnError = error; });
	const assertRunning = () => {
		if (spawnError) throw new Error(`the app did not start: ${spawnError.message}`);
		if (child.exitCode !== null || child.signalCode !== null) {
			throw new Error(`the app exited during startup (code ${child.exitCode ?? child.signalCode})`);
		}
	};

	try {
		const deadline = Date.now() + timeoutMs;
		while (!isUp(readLogs(logsDir))) {
			assertRunning();
			if (Date.now() > deadline) {
				const found = existsSync(logsDir) ? readdirSync(logsDir, { recursive: true }).join(', ') : 'none';
				throw new Error(`the app did not come up within ${timeoutMs / 1000} s; log files: ${found}`);
			}
			await sleep(250);
		}
		await sleep(settleMs); // let extensions activate
		assertRunning();
		const failures = readLogs(logsDir).flatMap(text => text.match(/^.*Activating extension '[^']+' failed.*$/gm) ?? []);
		if (failures.length) throw new Error(`an extension failed to activate:\n${failures.join('\n')}`);
	} finally {
		killTree(child);
		await removeDir(work);
	}
}

async function main(zip) {
	const app = mkdtempSync(join(tmpdir(), 'null-smoke-app-'));
	try {
		// Windows' own tar reads zips; the GNU tar that Git puts on PATH does not.
		const tar = join(process.env.SystemRoot, 'System32', 'tar.exe');
		const unpack = spawnSync(tar, ['-xf', resolve(zip), '-C', app], { stdio: 'inherit' });
		if (unpack.status !== 0) throw new Error(`could not unpack ${zip}`);
		const exe = join(app, 'null.exe');
		if (!existsSync(exe)) throw new Error('no null.exe at the zip root');
		await checkStart([exe]);
		console.log('smoke: the packaged app starts');
	} finally {
		await removeDir(app);
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main(process.argv[2]).catch(error => {
		console.error(`::error::smoke: ${error.message}`);
		process.exitCode = 1;
	});
}
