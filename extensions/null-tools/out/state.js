"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toolsState = void 0;
const fileStore_1 = require("./fileStore");
/** What null-tools remembers between runs. Kept in files, not in the memento VS Code offers: see `fileStore.ts`. */
const toolsState = (context) => (0, fileStore_1.openState)(context, 'null-tools');
exports.toolsState = toolsState;
//# sourceMappingURL=state.js.map