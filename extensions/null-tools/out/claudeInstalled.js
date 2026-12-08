'use strict';
Object.defineProperty(exports, "__esModule", { value: true });
exports.CLAUDE_INSTALLED_KEY = void 0;
exports.trackClaudeInstalled = trackClaudeInstalled;
/** Read by patches/005: shows the Claude button in the title bar. */
exports.CLAUDE_INSTALLED_KEY = 'null.claude.installed';
function trackClaudeInstalled(host) {
    // ponytail: a remote window shows the button even without Claude on the remote;
    // knowing for sure needs the proposed `extensionsAny` API.
    const update = () => host.setContext(exports.CLAUDE_INSTALLED_KEY, host.isRemote() || host.isInstalled());
    update();
    return host.onDidChange(update);
}
//# sourceMappingURL=claudeInstalled.js.map