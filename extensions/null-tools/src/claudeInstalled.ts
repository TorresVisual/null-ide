'use strict';

/** Read by patches/005: shows the Claude button in the title bar. */
export const CLAUDE_INSTALLED_KEY = 'null.claude.installed';

export interface ClaudeInstalledHost {
  isInstalled(): boolean;
  isRemote(): boolean;
  setContext(key: string, value: boolean): void;
  onDidChange(listener: () => void): { dispose(): void };
}

export function trackClaudeInstalled(host: ClaudeInstalledHost): { dispose(): void } {
  // ponytail: a remote window shows the button even without Claude on the remote;
  // knowing for sure needs the proposed `extensionsAny` API.
  const update = () => host.setContext(CLAUDE_INSTALLED_KEY, host.isRemote() || host.isInstalled());
  update();
  return host.onDidChange(update);
}
