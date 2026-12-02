// The app's outline rail (ticks, and a heading list on hover) over the editor, in plain DOM so the
// page needs no second copy of React. It uses the app's own classes, so the app's CSS styles it.
import { jumpToHeading } from '../app/src/components/OutlinePanel';
import { splitFrontmatter } from '../app/src/lib/frontmatter';
import { parseHeadings } from '../app/src/lib/outlineHeadings';

const el = (tag: string, className: string, text?: string) => {
    const node = document.createElement(tag);
    node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
};

export class Outline {
    private readonly panel = el('div', 'outline-panel');
    private content = '';
    private shown = true;

    /** `root` is an empty overlay; `pane` finds the rendered note, which headings are jumped to in. */
    constructor(private readonly root: HTMLElement, private readonly pane: () => ParentNode | null) {
        this.panel.addEventListener('mouseenter', () => this.render(true));
        this.panel.addEventListener('mouseleave', () => this.render(false));
    }

    update(changes: { content?: string; shown?: boolean }) {
        this.content = changes.content ?? this.content;
        this.shown = changes.shown ?? this.shown;
        // Not on every render: detaching the panel under the pointer would end the hover.
        if (this.shown !== this.root.contains(this.panel)) this.root.replaceChildren(...(this.shown ? [this.panel] : []));
        this.render(false);
    }

    private render(expanded: boolean) {
        // Frontmatter is not part of the note, and a YAML comment looks like a heading.
        const headings = parseHeadings(splitFrontmatter(this.content).body);

        const ticks = el('div', 'outline-ticks');
        ticks.setAttribute('aria-hidden', String(expanded));
        if (headings.length === 0) ticks.append(el('span', 'outline-tick outline-tick-empty'));
        for (const { level } of headings) {
            const tick = el('span', 'outline-tick');
            tick.style.width = `${Math.max(6, 20 - (level - 1) * 4)}px`;
            ticks.append(tick);
        }
        this.panel.replaceChildren(ticks);
        if (!expanded) return;

        const flyout = el('div', 'outline-flyout');
        flyout.append(el('p', 'outline-panel-title', 'Outline'));
        if (headings.length === 0) flyout.append(el('p', 'outline-empty', 'No headings in this note yet.'));
        const list = el('ul', 'outline-list');
        headings.forEach(({ level, text }, index) => {
            const item = el('button', 'outline-item', text || '(untitled heading)');
            item.style.paddingLeft = `${8 + (level - 1) * 12}px`;
            item.addEventListener('click', () => jumpToHeading(this.pane(), index));
            const row = el('li', '');
            row.append(item);
            list.append(row);
        });
        flyout.append(list);
        this.panel.append(flyout);
    }
}
