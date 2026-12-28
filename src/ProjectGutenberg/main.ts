import {
    ContentRating, DiscoverSectionType, type Chapter, type ChapterDetails, type DiscoverSection,
    type DiscoverSectionItem, type PagedResults, type SearchQuery, type SearchResultItem, type SourceManga,
} from '@paperback/types';
import { parse } from 'parse5';

const BASE = 'https://www.gutenberg.org';
interface Node {
    nodeName: string;
    tagName?: string;
    value?: string;
    attrs?: { name: string; value: string }[];
    childNodes?: Node[];
}
function attr(n: Node, key: string): string { return n.attrs?.find(a => a.name === key)?.value ?? ''; }
function find(n: Node, test: (n: Node) => boolean): Node[] {
    const result: Node[] = [], stack = [n];
    while (stack.length) {
        const current = stack.pop()!;
        if (test(current)) result.push(current);
        const children = current.childNodes ?? [];
        for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
    }
    return result;
}
function text(n: Node): string {
    if (n.nodeName === '#text') return n.value ?? '';
    if (['script', 'style', 'nav'].includes(n.tagName ?? '')) return '';
    if (n.tagName === 'br') return '\n';
    return (n.childNodes ?? []).map(text).join('');
}
function escapeXml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
async function page(path: string): Promise<Node> {
    const [response, data] = await Application.scheduleRequest({ url: BASE + path, method: 'GET', headers: { Referer: BASE + '/' } });
    if (response.status < 200 || response.status >= 300) throw new Error('Gutenberg: HTTP ' + response.status);
    return parse(Application.arrayBufferToUTF8String(data)) as unknown as Node;
}
function bookId(value: string): string {
    if (!/^\d+$/.test(value)) throw new Error('Invalid Gutenberg book ID');
    return value;
}
function cover(id: string): string { return BASE + '/cache/epub/' + id + '/pg' + id + '.cover.small.jpg'; }
const sections = [
    { id: 'day', title: 'Top hôm qua', anchor: 'books-last1' },
    { id: 'week', title: 'Top 7 ngày', anchor: 'books-last7' },
    { id: 'month', title: 'Top 30 ngày', anchor: 'books-last30' },
];
function entries(root: Node): SearchResultItem[] {
    const items = new Map<string, SearchResultItem>();
    for (const a of find(root, n => n.tagName === 'a')) {
        const id = attr(a, 'href').match(/^\/ebooks\/(\d+)$/)?.[1];
        if (!id || items.has(id)) continue;
        const title = text(a).trim() || attr(a, 'title');
        if (title) items.set(id, { mangaId: id, title, imageUrl: cover(id) });
    }
    return Array.from(items.values());
}
type Block = { title?: string; paragraphs: string[] };
function splitBook(root: Node): Block[] {
    const body = find(root, n => attr(n, 'id') === 'book' || attr(n, 'id') === 'content')[0] ??
        find(root, n => n.tagName === 'body')[0] ?? root;
    const nodes = find(body, n => ['h2', 'h3', 'h4', 'p', 'pre'].includes(n.tagName ?? ''));
    const blocks: Block[] = [];
    let current: Block = { paragraphs: [] };
    for (const n of nodes) {
        const value = text(n).trim();
        if (!value) continue;
        const heading = /^h[234]$/.test(n.tagName ?? '') ?
            /(?:^|\n)\s*((?:chapter|chapitre|kapitel|chương)\s+[\divxlc]+\b[^\n]*)/i.exec(value) : null;
        if (heading) {
            const before = value.slice(0, heading.index).trim();
            if (before && current.title) current.paragraphs.push(before);
            if (current.title && current.paragraphs.length) blocks.push(current);
            current = { title: heading[1].trim(), paragraphs: [] };
        } else if (n.tagName === 'p' || n.tagName === 'pre') {
            current.paragraphs.push(value);
        } else if (current.title) {
            current.paragraphs.push(value);
        }
    }
    if (current.paragraphs.length) blocks.push(current);
    return blocks;
}
async function bookBlocks(id: string): Promise<Block[]> {
    const blocks = splitBook(await page('/ebooks/' + bookId(id) + '.html.images'));
    if (!blocks.length) throw new Error('Không có bản HTML để đọc');
    return blocks;
}
class ProjectGutenbergExtension {
    async initialise(): Promise<void> {}
    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return sections.map(s => ({ id: s.id, title: s.title, type: DiscoverSectionType.simpleCarousel }));
    }
    async getDiscoverSectionItems(section: DiscoverSection): Promise<PagedResults<DiscoverSectionItem>> {
        const entry = sections.find(s => s.id === section.id);
        if (!entry) return { items: [] };
        const root = await page('/browse/scores/top');
        const heading = find(root, n => attr(n, 'id') === entry.anchor)[0];
        // The ranking list immediately follows its heading. Select by ID in the document.
        const lists = find(root, n => n.tagName === 'ol');
        const index = sections.indexOf(entry) * 2;
        const list = lists[index];
        const results = heading && list ? entries(list) : [];
        return { items: results.slice(0, 40).map(x => ({
            type: 'simpleCarouselItem', mangaId: x.mangaId, title: x.title, imageUrl: x.imageUrl,
        })) };
    }
    async getSearchResults(query: SearchQuery, metadata: unknown): Promise<PagedResults<SearchResultItem>> {
        const pageNumber = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const root = await page('/ebooks/search/?query=' + encodeURIComponent(query.title || '') + '&start_index=' + ((pageNumber - 1) * 25 + 1));
        const links = find(root, n => n.tagName === 'li' && attr(n, 'class').split(/\s+/).includes('booklink'));
        const items = links.flatMap(n => entries(n));
        const next = find(root, n => n.tagName === 'a' && attr(n, 'rel') === 'next').length;
        return next && items.length ? { items, metadata: pageNumber + 1 } : { items };
    }
    async getMangaDetails(id: string): Promise<SourceManga> {
        const root = await page('/ebooks/' + bookId(id));
        const heading = find(root, n => attr(n, 'id') === 'book_title')[0];
        if (!heading || !text(heading).trim()) throw new Error('Không tìm thấy sách');
        return { mangaId: id, mangaInfo: { primaryTitle: text(heading).trim(), secondaryTitles: [],
            synopsis: 'Bản sách điện tử Project Gutenberg. Ngôn ngữ tùy theo ấn bản.',
            thumbnailUrl: cover(id), contentRating: ContentRating.MATURE, contentType: 'novel', shareUrl: BASE + '/ebooks/' + id } };
    }
    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const id = bookId(sourceManga.mangaId);
        const info = await page('/ebooks/' + id);
        const epub = find(info, n => n.tagName === 'a' && attr(n, 'href') === '/ebooks/' + id + '.epub3.images').length > 0;
        const blocks = await bookBlocks(id);
        const chapters: Chapter[] = blocks.map((block, index) => ({ chapterId: id + ':' + index,
            sourceManga, title: block.title || 'Toàn bộ sách', chapNum: index + 1, langCode: 'en' })).reverse();
        if (epub) chapters.push({ chapterId: id + ':epub', sourceManga,
            title: 'Toàn bộ sách (EPUB)', chapNum: 0, langCode: 'en' });
        return chapters;
    }
    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const [id, position] = chapter.chapterId.split(':');
        if (position === 'epub') return { id: chapter.chapterId, mangaId: chapter.sourceManga.mangaId,
            type: 'file', format: 'epub', request: { url: BASE + '/ebooks/' + bookId(id) + '.epub3.images', method: 'GET' } };
        const block = (await bookBlocks(id))[Number(position)];
        if (!block) throw new Error('Không tìm thấy chương');
        const html = '<html xmlns="http://www.w3.org/1999/xhtml"><head></head><body>' +
            block.paragraphs.map(p => '<p>' + escapeXml(p) + '</p>').join('') + '</body></html>';
        return { id: chapter.chapterId, mangaId: chapter.sourceManga.mangaId, type: 'html', html };
    }
}
export const ProjectGutenberg = new ProjectGutenbergExtension();
