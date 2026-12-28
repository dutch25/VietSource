import {
    ContentRating, DiscoverSectionType, type Chapter, type ChapterDetails, type DiscoverSection,
    type DiscoverSectionItem, type PagedResults, type SearchQuery, type SearchResultItem, type SourceManga,
} from '@paperback/types';
import { parse } from 'parse5';
import { novelCardImage, novelImageUrl } from './novelImages';

interface Node {
    nodeName: string;
    tagName?: string;
    value?: string;
    attrs?: { name: string; value: string }[];
    childNodes?: Node[];
    parentNode?: Node;
}

function attr(n: Node, key: string): string { return n.attrs?.find(a => a.name === key)?.value ?? ''; }
function hasClass(n: Node, key: string): boolean { return attr(n, 'class').split(/\s+/).includes(key); }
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
function text(n: Node, paragraphs = false): string {
    if (n.nodeName === '#text') return n.value ?? '';
    if (['script', 'style', 'iframe', 'noscript'].includes(n.tagName ?? '') || hasClass(n, 'hidden')) return '';
    if (paragraphs && n.tagName === 'br') return '\n';
    const value = (n.childNodes ?? []).map(c => text(c, paragraphs)).join('');
    return paragraphs && ['p', 'div'].includes(n.tagName ?? '') ? value + '\n' : value;
}
function escapeXml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

export interface NovelSite {
    id: string;
    base: string;
    kind: 'xalo' | 'hh' | 'yy';
}

const HOME_SECTIONS: Record<NovelSite['kind'], string[]> = {
    xalo: ['Truyện Nổi Bật', 'Mới Cập Nhật', 'Truyện Mới Hoàn Thành', 'Truyện Mới Ra Lò',
        'Truyện Kỳ Huyễn Mới Cập Nhật', 'Truyện Võ Hiệp Mới Cập Nhật', 'Truyện Kinh Dị Mới Cập Nhật',
        'Truyện Cổ Đại Mới Cập Nhật'],
    hh: ['Đề cử hôm nay', 'Mới cập nhật', 'Truyện hot'],
    yy: ['Đề cử tuần này', 'Mới cập nhật', 'Truyện mới'],
};

export class NovelSource {
    constructor(private readonly site: NovelSite) {}
    async initialise(): Promise<void> {}

    private local(value: string): string {
        const raw = value.trim();
        const path = raw.startsWith(this.site.base + '/') ? raw.slice(this.site.base.length) : raw;
        return path.startsWith('/') && !path.startsWith('//') ? path.split(/[?#]/)[0] : '';
    }
    private absolute(value: string): string {
        if (/^https?:\/\//i.test(value)) return value;
        if (value.startsWith('//')) return 'https:' + value;
        return this.site.base + (value.startsWith('/') ? value : '/' + value);
    }
    protected async page(path: string): Promise<Node> {
        const [response, data] = await Application.scheduleRequest({
            url: this.absolute(path), method: 'GET', headers: { Referer: this.site.base + '/' },
        });
        if (response.status < 200 || response.status >= 300) throw new Error(this.site.id + ': HTTP ' + response.status);
        return parse(Application.arrayBufferToUTF8String(data)) as unknown as Node;
    }
    private isStory(path: string): boolean {
        return this.site.kind === 'xalo' ? /^\/[^/]+-0\.html$/.test(path) : /^\/truyen\/[^/]+\/?$/.test(path);
    }
    protected cards(root: Node): SearchResultItem[] {
        const items = new Map<string, SearchResultItem>();
        for (const a of find(root, n => n.tagName === 'a')) {
            const path = this.local(attr(a, 'href'));
            if (!this.isStory(path)) continue;
            const titleNode = find(a, n => hasClass(n, 'line-clamp-2') || n.tagName === 'h3' ||
                hasClass(n, 'story_title'))[0];
            let title = (attr(a, 'title') || (titleNode && text(titleNode)) || text(a)).replace(/\s+/g, ' ').trim();
            if (this.site.kind === 'yy' && !titleNode) {
                const cover = find(a, n => n.tagName === 'img' && /^Bìa truyện /i.test(attr(n, 'alt')))[0];
                if (cover) title = attr(cover, 'alt').replace(/^Bìa truyện\s*/i, '').trim();
            }
            if (!title || title.length > 160 || /^(đọc |chương |hồi |full\b|hoàn thành\b|\d{4}-|\d{1,2}$)/i.test(title)) continue;
            const src = novelCardImage(a);
            const previous = items.get(path);
            const imageUrl = novelImageUrl(src, this.site.base, this.site.id);
            if (!previous || (previous.imageUrl.includes('/static/icon.png') && src)) {
                items.set(path, { mangaId: path, title, imageUrl });
            }
        }
        return Array.from(items.values());
    }
    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return HOME_SECTIONS[this.site.kind].map((title, index) => ({
            id: String(index), title, type: DiscoverSectionType.simpleCarousel,
        }));
    }
    async getDiscoverSectionItems(section: DiscoverSection): Promise<PagedResults<DiscoverSectionItem>> {
        const title = HOME_SECTIONS[this.site.kind][Number(section.id)];
        if (!title) return { items: [] };
        const root = await this.page('/');
        const headings = find(root, n => n.tagName === 'h2' && text(n).trim().toLowerCase() === title.toLowerCase());
        for (const heading of headings) {
            let container = heading.parentNode;
            let best: SearchResultItem[] = [];
            for (let depth = 0; container && depth < 5; depth++, container = container.parentNode) {
                if (find(container, n => n.tagName === 'h2').length > 1) break;
                const items = this.cards(container);
                if (items.length > best.length) best = items;
            }
            if (best.length) return { items: best.slice(0, 40).map(x => ({
                type: 'simpleCarouselItem', mangaId: x.mangaId, title: x.title, imageUrl: x.imageUrl,
            })) };
        }
        return { items: [] };
    }
    async getSearchResults(query: SearchQuery, metadata: unknown): Promise<PagedResults<SearchResultItem>> {
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const q = encodeURIComponent(query.title || '');
        const path = this.site.kind === 'xalo' ? '/' + q + '/tim-kiem.html' + (page > 1 ? '?P=' + page : '') :
            this.site.kind === 'hh' ? '/?s=' + q + '&paged=' + page : '/tim-kiem?q=' + q + '&page=' + page;
        const root = await this.page(path);
        const items = this.cards(root);
        const next = find(root, n => n.tagName === 'a' && (attr(n, 'rel') === 'next' ||
            hasClass(n, 'next') || hasClass(n, 'next-page'))).length > 0;
        return next && items.length ? { items, metadata: page + 1 } : { items };
    }
    async getMangaDetails(id: string): Promise<SourceManga> {
        const path = this.local(id);
        if (!this.isStory(path)) throw new Error('Invalid story URL');
        const root = await this.page(path);
        const meta = (key: string) => {
            const m = find(root, n => n.tagName === 'meta' && (attr(n, 'property') === key || attr(n, 'name') === key))[0];
            return m ? attr(m, 'content') : '';
        };
        const h = find(root, n => n.tagName === 'h1')[0];
        const title = (h && text(h).trim()) || meta('og:title');
        if (!title) throw new Error('Không tìm thấy truyện');
        const cover = meta('og:image');
        return { mangaId: path, mangaInfo: {
            primaryTitle: title, secondaryTitles: [], synopsis: meta('og:description') || meta('description'),
            thumbnailUrl: novelImageUrl(cover, this.site.base, this.site.id), contentRating: ContentRating.MATURE,
            contentType: 'novel',
            shareUrl: this.absolute(path),
        } };
    }
    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const path = this.local(sourceManga.mangaId);
        if (!this.isStory(path)) throw new Error('Invalid story URL');
        const chapters = new Map<string, Chapter>();
        let last = 1;
        const add = (id: string, title: string, num: number) => {
            if (id && !chapters.has(id)) chapters.set(id, {
                chapterId: id, sourceManga, title, chapNum: num, langCode: 'vi',
            });
        };
        for (let page = 1; page <= last; page++) {
            const suffix = page === 1 ? '' : this.site.kind === 'xalo' ? '?P=' + page : '?tc=' + page;
            const root = await this.page(path + suffix);
            if (this.site.kind === 'yy') {
                const pattern = path.replace(/\/$/, '') + '/chuong-';
                let max = 0;
                for (const a of find(root, n => n.tagName === 'a')) {
                    const link = this.local(attr(a, 'href'));
                    if (!link.startsWith(pattern)) continue;
                    const n = Number(link.slice(pattern.length));
                    if (Number.isInteger(n) && n > max && n <= 30000) max = n;
                }
                // The detail page exposes the latest numbered chapter.
                for (let n = 1; n <= max; n++) add(pattern + n, 'Chương ' + n, n);
                break;
            }
            const list = find(root, n => hasClass(n, this.site.kind === 'xalo' ? 'chap-item' : 'chuong-row'));
            for (const row of list) for (const a of find(row, n => n.tagName === 'a')) {
                const id = this.local(attr(a, 'href'));
                const title = text(a).trim();
                const num = Number(title.match(/(?:chương|hồi)\s*([\d.]+)/i)?.[1]?.replace(/\./g, '') ?? 0);
                if (id && num) add(id, title, num);
            }
            if (this.site.kind === 'xalo') {
                const input = find(root, n => attr(n, 'id') === 'txtgo')[0];
                const total = input?.parentNode && text(input.parentNode).match(/\/(\d+)/);
                if (total) last = Math.min(500, Math.max(last, Number(total[1])));
            } else {
                for (const a of find(root, n => n.tagName === 'a')) {
                    const pageNum = Number(attr(a, 'href').match(/[?&]tc=(\d+)/)?.[1] ?? 0);
                    last = Math.min(500, Math.max(last, pageNum));
                }
            }
            if (page < last) await Application.sleep(0.3);
        }
        if (!chapters.size) throw new Error('Không tìm thấy danh sách chương');
        return Array.from(chapters.values()).sort((a, b) => b.chapNum - a.chapNum);
    }
    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const path = this.local(chapter.chapterId);
        if (!path) throw new Error('Invalid chapter URL');
        const root = await this.page(path);
        const content = find(root, n => this.site.kind === 'xalo' ? ['content_chap', 'chapcontent', 'lst_content'].includes(attr(n, 'id')) :
            hasClass(n, this.site.kind === 'hh' ? 'chuong-content' : 'reader-text'))[0];
        const body = content ? text(content, true).trim() : '';
        if (!body) throw new Error('Không tìm thấy nội dung chương');
        const paragraphs = body.split(/\n+/).map(x => x.trim()).filter(Boolean)
            .map(x => '<p>' + escapeXml(x) + '</p>').join('');
        const html = '<html xmlns="http://www.w3.org/1999/xhtml"><head></head><body>' + paragraphs + '</body></html>';
        return { id: chapter.chapterId, mangaId: chapter.sourceManga.mangaId, type: 'html', html } as unknown as ChapterDetails;
    }
}
