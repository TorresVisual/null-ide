// Claude Commands panel. The host sends HTML built by src/claudeCommands/commandsHtml.ts.
declare function acquireVsCodeApi(): { postMessage(message: unknown): void };

(function () {
  const vscode = acquireVsCodeApi();
  const main = document.querySelector('main')!;

  window.addEventListener('message', event => {
    if (typeof event.data.html !== 'string') return;
    const next = document.createElement('template');
    next.innerHTML = event.data.html;
    // Unchanged commands keep their node, so scrolling and text selection stay put.
    const old = new Map([...main.querySelectorAll('article')].map(a => [a.dataset.id, a]));
    for (const article of next.content.querySelectorAll('article')) {
      const same = old.get(article.dataset.id);
      if (same && same.outerHTML === article.outerHTML) article.replaceWith(same);
    }
    main.replaceChildren(next.content);
  });

  main.addEventListener('click', event => {
    const button = (event.target as Element).closest<HTMLElement>('button[data-action]');
    if (!button) return;
    const { action, id, index } = button.dataset;
    vscode.postMessage({ action, id, index: Number(index) });
  });

  vscode.postMessage({ action: 'ready' });
})();
