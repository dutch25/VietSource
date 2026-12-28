export interface ImageNode {
    nodeName: string;
    tagName?: string;
    attrs?: { name: string; value: string }[];
    childNodes?: ImageNode[];
    parentNode?: ImageNode;
}

function attribute(node: ImageNode, name: string): string {
    return node.attrs?.find(a => a.name === name)?.value ?? '';
}

function descendants(node: ImageNode, test: (n: ImageNode) => boolean): ImageNode[] {
    const found: ImageNode[] = [], pending = [node];
    while (pending.length) {
        const current = pending.pop()!;
        if (test(current)) found.push(current);
        const children = current.childNodes ?? [];
        for (let i = children.length - 1; i >= 0; i--) pending.push(children[i]);
    }
    return found;
}

// Paperback converts imageUrl to a native URL. Never return an empty string,
// a data URI, or an unvalidated HTML attribute in that field.
export function novelImageUrl(raw: string, base: string, id: string): string {
    let value = raw.trim();
    if (value.startsWith('//')) value = 'https:' + value;
    else if (value.startsWith('/') && !value.startsWith('//')) value = base + value;
    else if (!/^[a-z][a-z\d+.-]*:/i.test(value) && value && !/[\r\n]/.test(value)) value = base + '/' + value;
    if (/^https?:\/\/[a-z\d](?:[a-z\d.-]*[a-z\d])?(?::\d+)?(?:[/?#][^\s<>"\\]*)?$/i.test(value)
        && !/%(?![\da-f]{2})/i.test(value)) return value;
    return 'https://dutch25.github.io/VietSource/0.9/stable/' + id + '/static/icon.png';
}

function imageFrom(node: ImageNode): string {
    const images = descendants(node, n => n.tagName === 'img');
    for (const image of images) {
        const src = attribute(image, 'data-src') || attribute(image, 'data-original') || attribute(image, 'src');
        if (src && !/^data:/i.test(src)) return src;
    }
    for (const element of descendants(node, n => /background(?:-image)?\s*:/i.test(attribute(n, 'style')))) {
        const match = attribute(element, 'style').match(/url\(\s*['"]?([^'")]+)['"]?\s*\)/i);
        if (match?.[1]) return match[1].trim();
    }
    return '';
}

export function novelCardImage(anchor: ImageNode): string {
    const direct = imageFrom(anchor);
    if (direct) return direct;
    let parent = anchor.parentNode;
    for (let depth = 0; parent && depth < 5; depth++, parent = parent.parentNode) {
        const classes = attribute(parent, 'class').split(/\s+/);
        if (parent.tagName === 'li' || classes.some(c =>
            ['story_item_hot', 'story_item', 'shelf-item', 'hero-inner', 'row', 'book-item', 'story-card', 'capnhat-item', 'truyen-col'].includes(c))) {
            // A hero can contain a list of other covers. Prefer its own cover.
            if (classes.includes('hero-inner')) {
                const cover = descendants(parent, n => attribute(n, 'class').split(/\s+/).includes('hero-cover'))[0];
                return cover ? imageFrom(cover) : '';
            }
            return imageFrom(parent);
        }
    }
    return '';
}
