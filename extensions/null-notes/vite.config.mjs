// The webview build, into lib/ (untracked). Run through build.mjs.
import { embedPlugins } from './app/vite.embed.config.ts';

export default {
    base: './',
    publicDir: false,
    plugins: [embedPlugins()],
    build: {
        outDir: 'lib',
        emptyOutDir: true,
        // One stylesheet the page links itself; there is no index.html to inject it into.
        cssCodeSplit: false,
        rollupOptions: {
            input: 'webview/main.ts',
            output: {
                entryFileNames: 'webview.js',
                assetFileNames: asset =>
                    asset.names.some(name => name.endsWith('.css')) ? 'webview.css' : 'assets/[name]-[hash][extname]',
            },
        },
    },
};
