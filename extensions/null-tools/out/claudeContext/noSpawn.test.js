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
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
// Anti-goals of the Claude context meter (docs/specs/claude-context-design.md): never spawn
// `claude`, never write under ~/.claude, never touch the network.
// "http" alone is not banned: the panel's CSP meta tag is `http-equiv`; real network use is.
const BANNED = [
    ['child_process', /child_process/],
    ['exec(', /\bexec\(/],
    ['spawn(', /\bspawn\(/],
    ['writeFile', /writeFile/],
    ['appendFile', /appendFile/],
    ['fetch(', /\bfetch\(/],
    ['http(s) URL or module', /https?:\/\/|from ['"]https?['"]|require\(['"]https?['"]\)/],
];
(0, node_test_1.test)('src/claudeContext and src/claudeCommands never spawn, write files or use the network', () => {
    const src = path.resolve(__dirname, '..', '..', 'src');
    for (const folder of ['claudeContext', 'claudeCommands']) {
        const dir = path.join(src, folder);
        const sources = fs.readdirSync(dir).filter(f => f.endsWith('.ts') && !f.endsWith('.test.ts'));
        assert.ok(sources.length >= 5, 'expected to scan the sources in ' + folder);
        for (const file of sources) {
            const text = fs.readFileSync(path.join(dir, file), 'utf8');
            for (const [name, re] of BANNED)
                assert.ok(!re.test(text), `${file} contains ${name}`);
        }
    }
});
(0, node_test_1.test)('the banned patterns catch what they are meant to catch', () => {
    const hit = (s) => BANNED.some(([, re]) => re.test(s));
    assert.ok(hit("import { spawn } from 'child_process'"));
    assert.ok(hit('fs.writeFileSync(p, x)'));
    assert.ok(hit("const https = require('https')"));
    assert.ok(hit('await fetch(url)'));
    assert.ok(!hit('<meta http-equiv="Content-Security-Policy">'));
    assert.ok(!hit('vscode.commands.executeCommand(x)'));
});
//# sourceMappingURL=noSpawn.test.js.map