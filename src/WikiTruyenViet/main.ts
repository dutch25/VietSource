import {
    ContentRating, DiscoverSectionType, type Chapter, type ChapterDetails, type DiscoverSection,
    type DiscoverSectionItem, type PagedResults, type SearchQuery, type SearchResultItem, type SourceManga,
} from '@paperback/types';
import { parse } from 'parse5';
import { novelImageUrl } from '../novelImages';

const BASE = 'https://vi.wikisource.org';
const API = BASE + '/w/api.php?format=json&formatversion=2&';
const ID = 'WikiTruyenViet';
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
        const item = stack.pop()!;
        if (test(item)) result.push(item);
        const children = item.childNodes ?? [];
        for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
    }
    return result;
}
function text(n: Node): string {
    if (n.nodeName === '#text') return n.value ?? '';
    if (['script', 'style', 'nav'].includes(n.tagName ?? '') ||
        /(?:^|\s)(?:ws-noexport|noprint|mw-editsection|navbox)(?:\s|$)/.test(attr(n, 'class')) ||
        attr(n, 'id') === 'headerContainer') return '';
    if (n.tagName === 'br') return '\n';
    return (n.childNodes ?? []).map(text).join('');
}
function escapeXml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
let queue: Promise<unknown> = Promise.resolve();
const cache = new Map<string, { at: number; value: unknown }>();
async function request(query: string): Promise<any> {
    const cached = cache.get(query);
    if (cached && Date.now() - cached.at < 120000) return cached.value;
    const work = queue.then(async () => {
        const [response, data] = await Application.scheduleRequest({ url: API + query, method: 'GET', headers: {
            Referer: BASE + '/', 'User-Agent': 'Dutch25Paperback/1.0 (https://github.com/dutch25/VietSource)',
        } });
        if (response.status < 200 || response.status >= 300) throw new Error('Wikisource: HTTP ' + response.status);
        const result = JSON.parse(Application.arrayBufferToUTF8String(data));
        if (result.error) throw new Error(result.error.info || 'Wikisource API error');
        if (cache.size >= 64) cache.delete(cache.keys().next().value!);
        cache.set(query, { at: Date.now(), value: result });
        await Application.sleep(1);
        return result;
    });
    queue = work.catch(() => {});
    return work;
}
function item(page: any): SearchResultItem {
    return { mangaId: page.title, title: page.title,
        imageUrl: novelImageUrl(page.thumbnail?.source ?? '', BASE, ID), subtitle: page.description || undefined };
}
const sections = [
    { id: 'viet', title: 'Tiểu thuyết Việt Nam' },
    { id: 'world', title: 'Tiểu thuyết dịch · Thế giới' },
    { id: 'all', title: 'Tiểu thuyết trên Wikisource' },
];
const world = ['Tiếng gọi của rừng thẳm', 'Tiền căn báo hậu', 'Tam quốc diễn nghĩa (Nguyễn An Cư dịch)',
    'Đông Chu liệt quốc', 'Ngọc lê hồn (Ngô Văn Triện dịch)'];
async function parsed(title: string): Promise<any> {
    return (await request('action=parse&prop=text&disableeditsection=1&disabletoc=1&page=' + encodeURIComponent(title))).parse;
}
function document(html: string): Node { return parse(html) as unknown as Node; }
function wikiTitle(href: string): string {
    if (!href.startsWith('/wiki/')) return '';
    try { return decodeURIComponent(href.slice(6).split(/[?#]/)[0]).replace(/_/g, ' '); }
    catch { return ''; }
}

class WikiTruyenVietExtension {
    async initialise(): Promise<void> {}
    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return sections.map(s => ({ ...s, type: DiscoverSectionType.simpleCarousel }));
    }
    private async category(title: string, continuation?: string): Promise<PagedResults<SearchResultItem>> {
        const query = 'action=query&generator=categorymembers&gcmnamespace=0&gcmlimit=30&gcmtitle=' +
            encodeURIComponent('Thể loại:' + title) + '&prop=pageimages%7Cdescription&piprop=thumbnail&pithumbsize=400' +
            (continuation ? '&gcmcontinue=' + encodeURIComponent(continuation) : '');
        const data = await request(query);
        const items = (data.query?.pages ?? []).filter((p: any) => !p.title.includes('/')).map(item);
        return data.continue?.gcmcontinue ? { items, metadata: data.continue.gcmcontinue } : { items };
    }
    async getDiscoverSectionItems(section: DiscoverSection): Promise<PagedResults<DiscoverSectionItem>> {
        let results: SearchResultItem[] = [];
        if (section.id === 'world') {
            const data = await request('action=query&prop=pageimages%7Cdescription&piprop=thumbnail&pithumbsize=400&titles=' +
                encodeURIComponent(world.join('|')));
            results = (data.query?.pages ?? []).filter((p: any) => !p.missing).map(item);
        } else if (section.id === 'viet' || section.id === 'all') {
            results = (await this.category(section.id === 'viet' ? 'Tiểu thuyết Việt Nam' : 'Tiểu thuyết')).items;
        }
        return { items: results.map(x => ({ type: 'simpleCarouselItem', mangaId: x.mangaId, title: x.title, imageUrl: x.imageUrl })) };
    }
    async getSearchResults(query: SearchQuery, metadata: unknown): Promise<PagedResults<SearchResultItem>> {
        if (!query.title?.trim()) return this.category('Tiểu thuyết', typeof metadata === 'string' ? metadata : undefined);
        const offset = typeof metadata === 'number' ? metadata : 0;
        const data = await request('action=query&generator=search&gsrnamespace=0&gsrlimit=30&gsroffset=' + offset +
            '&gsrsearch=' + encodeURIComponent(query.title + ' incategory:"Tiểu thuyết"') +
            '&prop=pageimages%7Cdescription&piprop=thumbnail&pithumbsize=400');
        const items = (data.query?.pages ?? []).filter((p: any) => !p.title.includes('/')).map(item);
        return data.continue?.gsroffset !== undefined ? { items, metadata: data.continue.gsroffset } : { items };
    }
    async getMangaDetails(title: string): Promise<SourceManga> {
        const data = await request('action=query&prop=pageimages%7Cdescription&piprop=thumbnail&pithumbsize=400&titles=' + encodeURIComponent(title));
        const page = data.query?.pages?.[0];
        if (!page || page.missing) throw new Error('Không tìm thấy tác phẩm');
        return { mangaId: page.title, mangaInfo: {
            primaryTitle: page.title, secondaryTitles: [], synopsis: page.description || '',
            thumbnailUrl: item(page).imageUrl, contentRating: ContentRating.MATURE, contentType: 'novel',
            shareUrl: BASE + '/wiki/' + encodeURIComponent(page.title.replace(/ /g, '_')),
        } };
    }
    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const root = document((await parsed(sourceManga.mangaId)).text || '');
        const seen = new Set<string>(), chapters: Chapter[] = [];
        for (const a of find(root, n => n.tagName === 'a')) {
            const title = wikiTitle(attr(a, 'href'));
            if (!title.startsWith(sourceManga.mangaId + '/') || seen.has(title)) continue;
            seen.add(title);
            chapters.push({ chapterId: title, sourceManga, title: text(a).trim() || title.split('/').pop(),
                chapNum: chapters.length + 1, langCode: 'vi' });
        }
        if (!chapters.length) chapters.push({ chapterId: sourceManga.mangaId, sourceManga,
            title: sourceManga.mangaId, chapNum: 1, langCode: 'vi' });
        return chapters;
    }
    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const root = document((await parsed(chapter.chapterId)).text || '');
        const content = find(root, n => attr(n, 'class').split(/\s+/).includes('mw-parser-output'))[0] ?? root;
        const blocks = find(content, n => ['p', 'blockquote', 'pre', 'h2', 'h3'].includes(n.tagName ?? ''));
        const paragraphs = blocks.map(text).map(s => s.trim()).filter(Boolean);
        if (!paragraphs.length) throw new Error('Trang chưa có nội dung văn bản');
        const url = BASE + '/wiki/' + encodeURIComponent(chapter.chapterId.replace(/ /g, '_'));
        const html = '<html xmlns="http://www.w3.org/1999/xhtml"><head></head><body>' +
            paragraphs.map(s => '<p>' + escapeXml(s).replace(/\n/g, '<br/>') + '</p>').join('') +
            '<p>Nguồn: <a href="' + escapeXml(url) + '">Wikisource</a></p></body></html>';
        return { id: chapter.chapterId, mangaId: chapter.sourceManga.mangaId, type: 'html', html };
    }
}
export const WikiTruyenViet = new WikiTruyenVietExtension();
