"use strict";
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
exports.MAX_DIAGRAM_BYTES = void 0;
exports.diagramsDir = diagramsDir;
exports.readDiagram = readDiagram;
exports.writeDiagram = writeDiagram;
// Diagrams of a note (no vscode import): the `Name.diagrams/` folder holds an `.excalidraw`
// scene and the `.svg` preview for each. Paths go through `readablePath` / `writablePath`,
// built from the document's own path. Nothing here deletes a file.
const fs_1 = require("fs");
const path = __importStar(require("path"));
const paths_1 = require("./paths");
exports.MAX_DIAGRAM_BYTES = 20 * 1024 * 1024;
/** The note's diagrams folder, made if missing. Its path is what the app stores in the note. */
async function diagramsDir(notePath) {
    const folder = path.join(path.dirname(notePath), `${path.parse(notePath).name}.diagrams`);
    // Checked as a file inside it, which also refuses a folder that is a link.
    if (!await (0, paths_1.writablePath)(path.join(folder, 'probe.svg'), notePath))
        throw new Error('Cannot write beside this note.');
    await fs_1.promises.mkdir(folder, { recursive: true });
    return folder;
}
async function readDiagram(notePath, root, file) {
    const real = await (0, paths_1.readablePath)(file, notePath, root);
    // Diagram scenes and previews, and ink, which is `.svg`. Tested on where the path leads.
    if (!real || !/\.(excalidraw|svg)$/i.test(real))
        throw new Error(`Not available: ${file}`);
    if ((await fs_1.promises.stat(real)).size > exports.MAX_DIAGRAM_BYTES)
        throw new Error(`Too large: ${file}`);
    return fs_1.promises.readFile(real, 'utf8');
}
/** Replaces a scene or preview in the note's own diagrams folder. */
async function writeDiagram(notePath, file, content) {
    if (Buffer.byteLength(content) > exports.MAX_DIAGRAM_BYTES)
        throw new Error('The diagram is too large.');
    const own = path.join(path.dirname(notePath), `${path.parse(notePath).name}.diagrams`);
    const target = path.resolve(path.dirname(notePath), file);
    const real = /\.(excalidraw|svg)$/.test(target) && path.dirname(target) === own ? await (0, paths_1.writablePath)(file, notePath) : undefined;
    if (!real)
        throw new Error('Cannot write this diagram.');
    await fs_1.promises.mkdir(path.dirname(real), { recursive: true });
    await fs_1.promises.writeFile(real, content);
}
//# sourceMappingURL=diagrams.js.map