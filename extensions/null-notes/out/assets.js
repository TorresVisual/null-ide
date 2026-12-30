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
exports.isImageMime = exports.MAX_ASSET_BYTES = void 0;
exports.readAsset = readAsset;
exports.writeAsset = writeAsset;
// Images of a note (no vscode import): reads one for display and stores a pasted one in the
// note's `Name.assets/` folder. Paths go through `readablePath` / `writablePath`, built from
// the document's own path. Nothing here deletes a file.
const crypto_1 = require("crypto");
const fs_1 = require("fs");
const path = __importStar(require("path"));
const paths_1 = require("./paths");
exports.MAX_ASSET_BYTES = 20 * 1024 * 1024;
const EXTENSIONS = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/bmp': 'bmp',
    'image/svg+xml': 'svg',
};
const isImageMime = (mime) => Object.hasOwn(EXTENSIONS, mime);
exports.isImageMime = isImageMime;
// What Chromium shows in an <img>. Imported PDF pages are `.png`.
const READABLE = /\.(a?png|jpe?g|jfif|gif|webp|bmp|svg|avif|ico)$/i;
/** An image of the note as base64, or throws. `src` is the raw path as the note names it. */
async function readAsset(notePath, root, src) {
    const real = await (0, paths_1.readablePath)(src, notePath, root);
    // Tested on where the path leads, so a link with an image name cannot reach another file.
    if (!real || !READABLE.test(real))
        throw new Error(`Not available: ${src}`);
    if ((await fs_1.promises.stat(real)).size > exports.MAX_ASSET_BYTES)
        throw new Error(`Too large: ${src}`);
    return (await fs_1.promises.readFile(real)).toString('base64');
}
/** Stores an image beside the note and returns the path to put in its Markdown. */
async function writeAsset(notePath, mime, base64) {
    if (!(0, exports.isImageMime)(mime))
        throw new Error(`Not an image type: ${mime}`);
    const data = Buffer.from(base64, 'base64');
    if (data.length > exports.MAX_ASSET_BYTES)
        throw new Error('The image is too large.');
    const folder = `${path.parse(notePath).name}.assets`;
    // Time plus random, so two images in the same millisecond differ.
    const relative = `${folder}/image-${Date.now()}-${(0, crypto_1.randomBytes)(4).toString('hex')}.${EXTENSIONS[mime]}`;
    const target = await (0, paths_1.writablePath)(relative, notePath);
    if (!target)
        throw new Error('Cannot write beside this note.');
    await fs_1.promises.mkdir(path.dirname(target), { recursive: true });
    // 'wx' never replaces a file.
    await fs_1.promises.writeFile(target, data, { flag: 'wx' });
    return relative;
}
//# sourceMappingURL=assets.js.map