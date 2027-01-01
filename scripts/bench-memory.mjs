// Memory of an installed Null IDE and its language server under given settings (#30). Starts the app
// with a throwaway profile on a copy of this repository, so a window opens while it runs.
//
// Usage: node scripts/bench-memory.mjs --extension <installed extension dir> --open <file in the repo>
//          [--folder <folder in the repo>] [--set '<settings json>'] [--wait <seconds>] [--app <Null.exe>]
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { removeDir } from './windows-smoke.mjs';

const { values } = parseArgs({
	options: {
		app: { type: 'string', default: join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Null IDE', 'Null.exe') },
		extension: { type: 'string', multiple: true, default: [] },
		folder: { type: 'string', default: '.' },
		open: { type: 'string' },
		set: { type: 'string', default: '{}' },
		wait: { type: 'string', default: '240' },
	},
});

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const work = mkdtempSync(join(tmpdir(), 'null-mem-'));
const portable = join(work, 'portable');
const project = join(work, 'project');
mkdirSync(join(portable, 'user-data', 'User'), { recursive: true });
execFileSync('git', ['clone', '--quiet', '--depth', '1', `file://${repo}`, project]);
// Copied, not linked: removing the work folder must never reach the installed extension.
for (const dir of values.extension) cpSync(dir, join(portable, 'extensions', basename(dir)), { recursive: true });
writeFileSync(join(portable, 'user-data', 'User', 'settings.json'), JSON.stringify({
	'workbench.startupEditor': 'none',
	'window.restoreWindows': 'none',
	'extensions.autoCheckUpdates': false,
	'extensions.autoUpdate': false,
	'update.mode': 'none',
	'null.discord.enabled': false, // would reach the user's running Discord
	'null.updates.check': false, // would download an update for the installed app
	...JSON.parse(values.set),
}, null, '\t'));

const env = Object.fromEntries(Object.entries(process.env)
	.filter(([key]) => key !== 'ELECTRON_RUN_AS_NODE' && !key.startsWith('VSCODE_')));
Object.assign(env, {
	VSCODE_PORTABLE: portable,
	// One target folder for all runs, so only the first one compiles the dependencies.
	CARGO_TARGET_DIR: join(tmpdir(), 'null-mem-cargo-target'),
	CARGO_HOME: process.env.CARGO_HOME ?? join(homedir(), '.cargo'),
});

const folder = join(project, values.folder);
const args = [folder, '--disable-workspace-trust'];
if (values.open) args.push(join(project, values.open));
if (values.open && !existsSync(join(project, values.open))) throw new Error(`no such file: ${values.open}`);

/** Private bytes and CPU seconds of the process tree below `rootPid`, per process name. */
function sample(rootPid) {
	const script = `$all = Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,PrivatePageCount
$ids = @(${rootPid}); do { $new = @($all | Where-Object { $ids -contains $_.ParentProcessId -and $ids -notcontains $_.ProcessId } | ForEach-Object ProcessId); $ids += $new } while ($new.Count)
$all | Where-Object { $ids -contains $_.ProcessId } | Group-Object Name | ForEach-Object { "$($_.Name)=$([int](($_.Group | Measure-Object PrivatePageCount -Sum).Sum / 1MB))" }`;
	const out = execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' });
	return Object.fromEntries(out.trim().split(/\r?\n/).filter(Boolean).map(line => {
		const [name, mb] = line.split('=');
		return [name, Number(mb)];
	}));
}

const child = spawn(values.app, args, { env, stdio: 'ignore' });
try {
	const started = Date.now();
	let last;
	let peak = 0;
	while (Date.now() - started < Number(values.wait) * 1000) {
		await sleep(15_000);
		if (child.exitCode !== null) throw new Error(`the app exited with ${child.exitCode}; is it already running on this profile?`);
		last = sample(child.pid);
		const total = Object.values(last).reduce((sum, mb) => sum + mb, 0);
		peak = Math.max(peak, total);
		console.error(`+${Math.round((Date.now() - started) / 1000)}s ${total} MB ${JSON.stringify(last)}`);
	}
	console.log(JSON.stringify({ set: JSON.parse(values.set), final: last, peakTotalMb: peak }));
} finally {
	// Only while it runs: Windows reuses the id of a process that is gone.
	if (child.exitCode === null) spawnSync('taskkill', ['/T', '/F', '/PID', String(child.pid)]);
	await sleep(3000);
	await removeDir(work);
}
