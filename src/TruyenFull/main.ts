import {
    ContentRating, DiscoverSectionType,
    type Chapter, type ChapterDetails, type DiscoverSection,
    type DiscoverSectionItem, type PagedResults, type SearchQuery,
    type SearchResultItem, type SourceManga,
} from '@paperback/types';
import { parse } from 'parse5';

const BASE = 'https://etruyen.io';

interface HtmlNode {
    nodeName: string;
    tagName?: string;
    value?: string;
    attrs?: { name: string; value: string }[];
    childNodes?: HtmlNode[];
}

function attr(node: HtmlNode, name: string): string {
    return node.attrs?.find(a => a.name === name)?.value ?? '';
}

function findAll(node: HtmlNode, test: (n: HtmlNode) => boolean): HtmlNode[] {
    const result: HtmlNode[] = [];
    const pending = [node];
    while (pending.length) {
        const current = pending.pop()!;
        if (test(current)) result.push(current);
        if (current.childNodes) {
            for (let i = current.childNodes.length - 1; i >= 0; i--) pending.push(current.childNodes[i]);
        }
    }
    return result;
}

function text(node: HtmlNode, reading = false): string {
    if (node.nodeName === '#text') return node.value ?? '';
    if (['script', 'style', 'iframe', 'noscript'].includes(node.tagName ?? '') ||
        /(?:^|\s)(?:ads|adsbygoogle)(?:\s|$)/.test(attr(node, 'class'))) return '';
    if (reading && node.tagName === 'br') return '\n';
    const value = (node.childNodes ?? []).map(n => text(n, reading)).join('');
    return reading && ['p', 'div'].includes(node.tagName ?? '') ? value + '\n' : value;
}

function localPath(value: string, prefix: string): string | undefined {
    const absolute = value.trim().replace(/^https?:\/\/etruyen\.io(?=\/|$)/i, '');
    if (/^(?:https?:)?\/\//i.test(absolute)) return undefined;
    const path = absolute.split(/[?#]/)[0];
    return path.startsWith(prefix) ? path.replace(/\/?$/, '/') : undefined;
}

function absoluteUrl(value: string): string {
    if (/^https?:\/\//i.test(value)) return value;
    if (value.startsWith('//')) return 'https:' + value;
    return BASE + (value.startsWith('/') ? value : '/' + value);
}

function escapeXml(value: string): string {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

async function fetchPage(path: string): Promise<HtmlNode> {
    const [response, data] = await Application.scheduleRequest({
        url: absoluteUrl(path), method: 'GET', headers: { Referer: BASE + '/' },
    });
    if (response.status < 200 || response.status >= 300) throw new Error('TruyenFull: HTTP ' + response.status);
    return parse(Application.arrayBufferToUTF8String(data)) as unknown as HtmlNode;
}

function cards(root: HtmlNode): SearchResultItem[] {
    const found = new Map<string, SearchResultItem>();
    for (const a of findAll(root, n => n.tagName === 'a')) {
        const path = localPath(attr(a, 'href'), '/truyen/');
        if (!path || !/^\/truyen\/[^/]+\/$/.test(path)) continue;
        const image = findAll(a, n => n.tagName === 'img')[0];
        const title = (attr(a, 'title') || (image && attr(image, 'alt')) || text(a)).trim();
        if (!title || title.length > 180 || /^(chương|đọc tiếp)/i.test(title)) continue;
        const imageUrl = image && (attr(image, 'data-src') || attr(image, 'src'));
        const old = found.get(path);
        if (!old || (!old.imageUrl && imageUrl)) {
            found.set(path, { mangaId: path, title, imageUrl: imageUrl ? absoluteUrl(imageUrl) : '' });
        }
    }
    return Array.from(found.values());
}

function chapterPage(value: string): number {
    return Number(value.match(/[?&]chapter_page=(\d+)/)?.[1] ?? 0);
}

class TruyenFullExtension {
    async initialise(): Promise<void> {}

    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return [{ id: 'latest', title: 'Truyện mới cập nhật', type: DiscoverSectionType.simpleCarousel }];
    }

    async getDiscoverSectionItems(section: DiscoverSection): Promise<PagedResults<DiscoverSectionItem>> {
        if (section.id !== 'latest') return { items: [] };
        const root = await fetchPage('/');
        return { items: cards(root).map(item => ({
            type: 'simpleCarouselItem', mangaId: item.mangaId, title: item.title, imageUrl: item.imageUrl,
        })) };
    }

    async getSearchResults(query: SearchQuery, metadata: unknown): Promise<PagedResults<SearchResultItem>> {
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const root = await fetchPage('/?s=' + encodeURIComponent(query.title || '') + '&post_type=tv6_story&paged=' + page);
        const items = cards(root);
        const next = findAll(root, n => n.tagName === 'a' &&
            (attr(n, 'rel') === 'next' || /(?:^|\s)next(?:\s|$)/.test(attr(n, 'class')))).length > 0;
        return next && items.length ? { items, metadata: page + 1 } : { items };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const path = localPath(mangaId, '/truyen/');
        if (!path) throw new Error('Invalid story URL');
        const root = await fetchPage(path);
        const meta = (key: string) => {
            const node = findAll(root, n => n.tagName === 'meta' &&
                (attr(n, 'property') === key || attr(n, 'name') === key))[0];
            return node ? attr(node, 'content') : '';
        };
        const heading = findAll(root, n => n.tagName === 'h1')[0];
        const primaryTitle = (heading && text(heading).trim()) || meta('og:title');
        if (!primaryTitle) throw new Error('Không tìm thấy truyện');
        const desc = findAll(root, n => /(?:^|\s)(?:desc-text|desc-text-full|story-summary|summary-content)(?:\s|$)/.test(attr(n, 'class')))[0];
        const author = findAll(root, n => n.tagName === 'a' && attr(n, 'href').includes('/tac-gia/'))[0];
        const cover = meta('og:image');
        return {
            mangaId: path,
            mangaInfo: {
                primaryTitle, secondaryTitles: [], synopsis: (desc && text(desc, true).trim()) || meta('description'),
                thumbnailUrl: cover ? absoluteUrl(cover) : '', contentRating: ContentRating.MATURE,
                author: author ? text(author).trim() : undefined, shareUrl: absoluteUrl(path),
            },
        };
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const path = localPath(sourceManga.mangaId, '/truyen/');
        if (!path) throw new Error('Invalid story URL');
        const chapters = new Map<string, Chapter>();
        let last = 1;
        for (let page = 1; page <= last; page++) {
            const root = await fetchPage(path + (page === 1 ? '' : '?chapter_page=' + page));
            const list = findAll(root, n => attr(n, 'id') === 'list-chapter')[0];
            if (list) for (const a of findAll(list, n => n.tagName === 'a')) {
                const id = localPath(attr(a, 'href'), '/chuong/');
                if (!id || chapters.has(id)) continue;
                const title = (attr(a, 'title') || text(a)).trim();
                const match = title.match(/(?:chương|chapter)\s*([\d]+(?:[.,]\d+)?)/i);
                chapters.set(id, {
                    chapterId: id, sourceManga, langCode: 'vi',
                    chapNum: match ? Number(match[1].replace(',', '.')) : chapters.size + 1, title,
                });
            }
            for (const a of findAll(root, n => n.tagName === 'a')) {
                const href = attr(a, 'href');
                if (href.includes(path)) last = Math.max(last, chapterPage(href));
            }
        }
        if (!chapters.size) throw new Error('Không tìm thấy danh sách chương');
        return Array.from(chapters.values()).sort((a, b) => b.chapNum - a.chapNum);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const path = localPath(chapter.chapterId, '/chuong/');
        if (!path) throw new Error('Invalid chapter URL');
        const root = await fetchPage(path);
        const content = findAll(root, n => attr(n, 'id') === 'chapter-c')[0];
        const body = content ? text(content, true).trim() : '';
        if (!body) throw new Error('Không tìm thấy nội dung chương');
        const paragraphs = body.split(/\n+/).map(line => line.trim()).filter(Boolean)
            .map(line => '<p>' + escapeXml(line) + '</p>').join('');
        const html = '<html xmlns="http://www.w3.org/1999/xhtml"><head></head><body>' + paragraphs + '</body></html>';
        return { id: chapter.chapterId, mangaId: chapter.sourceManga.mangaId, type: 'html', html } as unknown as ChapterDetails;
    }
}

export const TruyenFull = new TruyenFullExtension();
