import { Marked } from "marked";

const marked = new Marked({ gfm: true, breaks: false });

/** Convierte `{@link Nombre}` y `{@link Nombre texto}` en enlaces internos. */
function resolveInlineLinks(md: string): string {
    return md.replace(/\{@(?:link|linkcode|linkplain)\s+([^\s}|]+)(?:[\s|]+([^}]+))?\}/g, (_, target: string, label?: string) => {
        if (/^https?:\/\//.test(target)) return `[${label?.trim() || target}](${target})`;
        return `[\`${label?.trim() || target}\`](#/ref/${encodeURIComponent(target)})`;
    });
}

export function renderMarkdown(md: string | undefined): string | undefined {
    if (!md || !md.trim()) return undefined;
    const html = marked.parse(resolveInlineLinks(md), { async: false });
    // Los enlaces externos se abren en otra pestaña.
    return html.replace(/<a href="(https?:\/\/[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener"');
}

export function renderInlineMarkdown(md: string | undefined): string | undefined {
    if (!md || !md.trim()) return undefined;
    return marked.parseInline(resolveInlineLinks(md), { async: false });
}

export function normalizeMd(md: string | undefined): string | undefined {
    return md ? resolveInlineLinks(md) : undefined;
}
