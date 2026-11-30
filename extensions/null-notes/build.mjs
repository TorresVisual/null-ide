// Builds the webview into lib/ with the app's own Vite (see vite.config.mjs).
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// The app finds the modules it cuts by comparing paths as text, so a shell that starts in
// `d:\` while files resolve to `D:\` would leave them in the bundle. Use the on-disk casing.
const root = realpathSync.native(import.meta.dirname);
process.chdir(root);
const { build } = await import(pathToFileURL(join(root, 'app/node_modules/vite/dist/node/index.js')).href);
await build({ root, configFile: join(root, 'vite.config.mjs') });
