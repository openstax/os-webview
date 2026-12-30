// {{name}} or {{name|fallback}}
const TAG = /\{\{\s*(\w+)\s*(?:\|([^{}]*))?\}\}/g;
// Text inside these is not escaped, or is re-read as markup, when serialized
const RAW_TEXT = 'script, style, noscript, iframe, xmp, noembed, noframes, plaintext';

export type TagLookup = (name: string) => string | undefined;

export function lookupIn(values: Record<string, string | undefined>): TagLookup {
    return (name) => Reflect.getOwnPropertyDescriptor(values, name)?.value;
}

// For plain strings, which the renderer escapes. Use interpolateHtml for markup.
export function interpolateText(template: string, lookup: TagLookup) {
    return template.replace(TAG, (_, name: string, fallback = '') => lookup(name) || fallback.trim());
}

function fillTextNode(node: Node, lookup: TagLookup) {
    const before = node.nodeValue as string;
    const after = node.parentElement?.closest(RAW_TEXT) ? before : interpolateText(before, lookup);

    node.nodeValue = after;
    return after !== before;
}

// Values are written into parsed text nodes only, so they can never become
// markup, and tags inside attributes (link targets) are left alone.
export function interpolateHtml(html: string, lookup: TagLookup) {
    if (!html.includes('{{')) {
        return html;
    }
    const template = document.createElement('template');

    template.innerHTML = html;

    const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
    let changed = false;

    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        changed = fillTextNode(node, lookup) || changed;
    }
    return changed ? template.innerHTML : html;
}
