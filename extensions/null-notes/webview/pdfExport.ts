// Paginates the note with the app's own print code and returns it as styles plus markup with
// every image and font inlined, for the host to print (#181). Nothing here runs script on the
// printed page: the host wraps this in its own policy.
import { buildPageCss } from '../app/src/lib/printPreviewCss';
import { adaptInkForPrint, markPageBreaks, withPrintMount } from '../app/src/lib/printMount';

const readAsDataUrl = (blob: Blob) =>
    new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
    });

const dataUrl = async (url: string) => readAsDataUrl(await (await fetch(url)).blob());

// The page's own copy of an image, for sources `fetch` may not read (blob: URLs).
function viaCanvas(img: HTMLImageElement): string | undefined {
    if (!img.naturalWidth) return undefined;
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    try {
        canvas.getContext('2d')?.drawImage(img, 0, 0);
        return canvas.toDataURL('image/png');
    } catch {
        return undefined;
    }
}

const URL_RE = /url\(\s*(['"]?)(?!data:|#)([^'")]+)\s*\)/g;

/** CSS with every `url()` that is not already inline turned into a data URI. */
async function inlineUrls(css: string, base: string): Promise<string> {
    const found = new Map<string, string>();
    for (const match of css.matchAll(URL_RE)) {
        const raw = match[2] ?? '';
        if (!found.has(raw)) found.set(raw, await dataUrl(new URL(raw, base).href).catch(() => ''));
    }
    return css.replace(URL_RE, (whole, _quote: string, raw: string) => (found.get(raw) ? `url(${found.get(raw)})` : whole));
}

async function allStyles(): Promise<string> {
    const parts: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
        const base = sheet.href ?? document.baseURI;
        let text: string;
        try {
            // cssRules, not the tag text: Paged.js adds rules with insertRule.
            text = Array.from(sheet.cssRules).map(rule => rule.cssText).join('\n');
        } catch {
            text = sheet.href ? await fetch(sheet.href).then(r => r.text()).catch(() => '') : '';
        }
        parts.push(await inlineUrls(text, base));
    }
    // Printing rules apply on screen too, so the page also reads in a browser.
    return parts.join('\n').replace(/@media\s+print/g, '@media all');
}

// Without this, ticked checkboxes print unticked: the tick animates in from scale(0).
const PAGE_RULES = `
/* The editor's hint on blocks it cannot write back. */
[data-source-only] { border: 0 !important; padding: 0 !important; }
[data-source-only]::after { display: none !important; }
*, *::before, *::after { animation: none !important; transition: none !important; }
@media screen { html, body { background: #808080; } .pagedjs_page { background: #fff; color: #000; margin: 10mm auto; } }`;

function cloneForPagination(el: HTMLElement): HTMLElement {
    const clone = el.cloneNode(true) as HTMLElement;
    // Paged.js would carry the screen-only width and margins into its page layout.
    clone.removeAttribute('class');
    clone.querySelectorAll('.fold-hidden, .fold-able').forEach(e => e.classList.remove('fold-hidden', 'fold-able', 'fold-collapsed'));
    clone.querySelectorAll('.fold-toggle').forEach(e => e.remove());
    markPageBreaks(clone);
    adaptInkForPrint(clone);
    return clone;
}

async function serializePages(root: HTMLElement): Promise<string> {
    // The live elements hold the state (checked, drawn canvases); the clone is what we change.
    const copy = root.cloneNode(true) as HTMLElement;
    const live = (selector: string) => Array.from(root.querySelectorAll<HTMLElement>(selector));
    const mine = (selector: string) => Array.from(copy.querySelectorAll<HTMLElement>(selector));
    live('input[type=checkbox]').forEach((box, i) => {
        const target = mine('input[type=checkbox]')[i] as HTMLInputElement | undefined;
        if (target) target.toggleAttribute('checked', (box as HTMLInputElement).checked);
    });
    const canvases = mine('canvas');
    live('canvas').forEach((canvas, i) => {
        const img = document.createElement('img');
        try { img.src = (canvas as HTMLCanvasElement).toDataURL('image/png'); } catch { /* tainted: left blank */ }
        img.style.cssText = canvases[i]?.style.cssText ?? '';
        canvases[i]?.replaceWith(img);
    });
    const sources = live('img');
    await Promise.all(mine('img').map(async (img, i) => {
        const src = img.getAttribute('src') ?? '';
        if (!src || src.startsWith('data:')) return;
        const inline = await dataUrl(src).catch(() => (sources[i] instanceof HTMLImageElement ? viaCanvas(sources[i]) : undefined));
        if (inline) img.setAttribute('src', inline);
    }));
    copy.querySelectorAll('script, iframe, object, embed, link').forEach(e => e.remove());
    return copy.outerHTML;
}

/** The note as paginated pages: `css` and `body`, for the host to print. */
export interface PdfHeaders { pageNumber: boolean; title: boolean; date: boolean }

export async function renderPages(content: HTMLElement, title: string, locale: string, show: PdfHeaders): Promise<{ css: string; body: string }> {
    const pageCss = buildPageCss({ showPageNumber: show.pageNumber, showTitle: show.title, showDate: show.date, title, date: new Date().toLocaleDateString(locale) });
    return withPrintMount(cloneForPagination(content), pageCss, async () => {
        const root = document.getElementById('print-root');
        if (!root) throw new Error('Nothing to print.');
        return { css: (await allStyles()) + PAGE_RULES, body: await serializePages(root) };
    });
}
