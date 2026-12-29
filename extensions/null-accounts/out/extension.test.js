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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = __importDefault(require("node:assert"));
const fs = __importStar(require("node:fs"));
const node_module_1 = __importDefault(require("node:module"));
const os = __importStar(require("node:os"));
const path = __importStar(require("node:path"));
const node_test_1 = require("node:test");
const fileStore_1 = require("./fileStore");
const testFakes_1 = require("./testFakes");
// Only what a paused start may touch: anything else in `activate` fails on a missing member.
const errors = [];
const commands = new Map();
const vscodeStub = {
    window: { showErrorMessage: async (message) => { errors.push(message); return undefined; } },
    commands: {
        registerCommand: (id, run) => { commands.set(id, run); return { dispose: () => { } }; },
    },
};
const loader = node_module_1.default;
const load = loader._load;
loader._load = function (request, ...rest) {
    return request === 'vscode' ? vscodeStub : load.call(this, request, ...rest);
};
(0, node_test_1.test)('activate with a damaged data file names it, stays usable for dependents and leaves it alone', async (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'null-accounts-activate-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const globalState = new testFakes_1.FakeMeta();
    globalState.data.set(fileStore_1.STORE_ID_KEY, 'profile');
    const file = path.join(root, 'profile', 'null-accounts.accounts.json');
    fs.mkdirSync(path.dirname(file));
    fs.writeFileSync(file, '{"value": [');
    const { activate } = require('./extension');
    const api = activate({ globalStorageUri: { fsPath: root }, globalState, subscriptions: [] });
    node_assert_1.default.strictEqual(errors.length, 1);
    node_assert_1.default.ok(errors[0].includes(file), errors[0]);
    node_assert_1.default.deepStrictEqual(api.getAccounts(), []);
    node_assert_1.default.strictEqual(api.getAccountForFolder({ fsPath: root }), undefined);
    node_assert_1.default.strictEqual(await api.ensureAccountForFolder({ fsPath: root }), undefined);
    node_assert_1.default.strictEqual(await api.getToken({ id: 'x' }), undefined);
    commands.get('null-accounts.open')();
    node_assert_1.default.ok(errors.at(-1).includes(file), 'a command explains why nothing happens');
    node_assert_1.default.strictEqual(fs.readFileSync(file, 'utf8'), '{"value": [');
});
//# sourceMappingURL=extension.test.js.map