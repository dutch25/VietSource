import {
    ContentRating, DiscoverSectionType, Form, Section, SelectRow, type Chapter, type ChapterDetails, type DiscoverSection,
    type DiscoverSectionItem, type FormSectionElement, type Metadata, type PagedResults, type SearchFilter, type SearchQuery, type SearchResultItem, type SourceManga,
} from '@paperback/types';
import { parse } from 'parse5';
import { novelCardImage, novelImageUrl } from './novelImages';

function normalize09SearchQuery(query: any): any {
    const meta: Record<string, unknown> = {
        ...(query?.metadata && typeof query.metadata === 'object' ? query.metadata : {}),
    };
    const filters = Array.isArray(query?.filters) ? query.filters : [];
    for (const f of filters) {
        if (!f || !f.id) continue;
        if (typeof f.value === 'string') {
            if (f.value) {
                meta[f.id] = [f.value];
                if (f.id === 'genre' || f.id === 'genres') meta.genre = f.value;
            }
        } else if (Array.isArray(f.value)) {
            const arr = f.value.map(v => String(v)).filter(Boolean);
            if (arr.length > 0) {
                meta[f.id] = arr;
                if (f.id === 'genre' || f.id === 'genres') meta.genre = arr[0];
            }
        } else if (f.value && typeof f.value === 'object') {
            const inc: string[] = [];
            const exc: string[] = [];
            for (const [k, state] of Object.entries(f.value)) {
                if (state === 'included') inc.push(k);
                else if (state === 'excluded') exc.push(k);
            }
            if (inc.length > 0) {
                meta[f.id] = inc;
                if ((f.id === 'genre' || f.id === 'genres') && !meta.genre) meta.genre = inc[0];
            }
            if (exc.length > 0) meta.exclude = exc;
        }
    }
    return { ...(query ?? {}), filters, metadata: meta };
}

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

export class GenreSearchForm extends Form {
    override get requiresExplicitSubmission(): boolean {
        return true;
    }
    private selected: string[];
    private readonly genres: { id: string; title: string }[];
    constructor(
        genres: { id: string; title: string }[],
        initialGenre?: string,
    ) {
        super();
        this.genres = [...genres].sort((a, b) => a.title.localeCompare(b.title, 'vi', { sensitivity: 'base' }));
        this.selected = initialGenre ? [initialGenre] : [];
    }
    override getSections(): FormSectionElement<unknown>[] {
        return [
            Section('genre_section', [
                SelectRow('genre', {
                    title: 'Thể Loại',
                    value: this.selected,
                    minItemCount: 0,
                    maxItemCount: 1,
                    layout: 'list',
                    items: this.genres,
                    options: this.genres,
                    onValueChange: Application.Selector(this as GenreSearchForm, 'onGenreChange'),
                } as any),
            ]),
        ];
    }
    async onGenreChange(value: string[]): Promise<void> {
        this.selected = value;
    }
    override async formDidSubmit(): Promise<void> {}
    override formDidCancel(): void {}
    getSearchQueryMetadata(): Metadata {
        return this.selected[0] ? { genre: this.selected[0] } : {};
    }
    to09SearchFilters(): SearchFilter[] {
        if (this.genres.length === 0) return [];
        return [
            {
                type: 'dropdown',
                id: 'genre',
                title: 'Thể Loại',
                options: [{ id: '', value: 'Tất cả' }, ...this.genres.map(g => ({ id: g.id, value: g.title }))],
                value: this.selected[0] ?? '',
            },
        ];
    }
}

const CATEGORY_SECTIONS: Record<'xalo' | 'hh', [string, string][]> = {
    xalo: [['Tiên Hiệp', 'tien-hiep'], ['Tu Tiên', 'tu-tien'], ['Huyền Huyễn', 'huyen-huyen'],
        ['Kỳ Huyễn', 'ky-huyen'], ['Võ Hiệp', 'vo-hiep'],
        ['Hệ Thống', 'he-thong'], ['Cổ Đại', 'co-dai'], ['Mạt Thế', 'mat-the']],
    hh: [['Hay Hot', 'hay-hot'], ['Huyền Huyễn', 'huyen-huyen'],
        ['Kiếm Hiệp', 'kiem-hiep'], ['Hệ Thống', 'he-thong'], ['Tiên Hiệp', 'tien-hiep']],
};

const ALL_HH_GENRES: [string, string][] = [
    ['Cổ Đại', 'co-dai'], ['Dị Giới', 'di-gioi'], ['Dị Năng', 'di-nang'],
    ['Hay Hot', 'hay-hot'], ['Hệ Thống', 'he-thong'], ['Huyền Huyễn', 'huyen-huyen'],
    ['Kiếm Hiệp', 'kiem-hiep'], ['Mạt Thế', 'mat-the'], ['Tiên Hiệp', 'tien-hiep'],
];

// Expose every required selector directly to the Paperback JavaScript bridge.
export function exposeNovelSource<T extends Pick<NovelSource, 'initialise' | 'getDiscoverSections' |
    'getDiscoverSectionItems' | 'getSearchResults' | 'getMangaDetails' | 'getChapters' | 'getChapterDetails'>>(source: T) {
    const rec = source as unknown as Record<string, unknown>;
    const hasAdv = typeof rec.getAdvancedSearchForm === 'function';
    const hasFilters = typeof rec.getSearchFilters === 'function' || hasAdv;
    return {
        initialise: source.initialise.bind(source),
        getDiscoverSections: source.getDiscoverSections.bind(source),
        getDiscoverSectionItems: source.getDiscoverSectionItems.bind(source),
        async getSearchResults(query: any, metadata?: unknown, sortingOption?: any): Promise<PagedResults<SearchResultItem>> {
            return source.getSearchResults(normalize09SearchQuery(query), metadata, sortingOption);
        },
        getMangaDetails: source.getMangaDetails.bind(source),
        getChapters: source.getChapters.bind(source),
        getChapterDetails: source.getChapterDetails.bind(source),
        async getViewMoreItems(id: string, metadata?: unknown): Promise<PagedResults<DiscoverSectionItem>> {
            const section = (await source.getDiscoverSections()).find(s => s.id === id);
            return section ? source.getDiscoverSectionItems(section, metadata) : { items: [] };
        },
        ...(hasFilters
            ? {
                async getSearchFilters(): Promise<SearchFilter[]> {
                    if (typeof rec.getSearchFilters === 'function') {
                        return (source as unknown as { getSearchFilters: () => Promise<SearchFilter[]> }).getSearchFilters();
                    }
                    const form = await (source as unknown as { getAdvancedSearchForm: (q: unknown) => Promise<GenreSearchForm> })
                        .getAdvancedSearchForm({ title: '', filters: [] });
                    return form && typeof form.to09SearchFilters === 'function' ? form.to09SearchFilters() : [];
                },
            }
            : {}),
        ...(typeof (source as unknown as Record<string, unknown>).getSortingOptions === 'function'
            ? {
                getSortingOptions: (
                    (source as unknown as { getSortingOptions: (...args: unknown[]) => unknown })
                        .getSortingOptions.bind(source)
                ),
            }
            : {}),
        ...(typeof (source as unknown as Record<string, unknown>).getAdvancedSearchForm === 'function'
            ? {
                getAdvancedSearchForm: (
                    (source as unknown as { getAdvancedSearchForm: (...args: unknown[]) => unknown })
                        .getAdvancedSearchForm.bind(source)
                ),
            }
            : {}),
        ...(typeof (source as unknown as Record<string, unknown>).cloudflareBypassCompleted === 'function'
            ? {
                cloudflareBypassCompleted: (
                    (source as unknown as { cloudflareBypassCompleted: (...args: unknown[]) => unknown })
                        .cloudflareBypassCompleted.bind(source)
                ),
            }
            : {}),
        ...(typeof (source as unknown as Record<string, unknown>).saveCloudflareBypassCookies === 'function'
            ? {
                saveCloudflareBypassCookies: (
                    (source as unknown as { saveCloudflareBypassCookies: (...args: unknown[]) => unknown })
                        .saveCloudflareBypassCookies.bind(source)
                ),
            }
            : {}),
    };
}

async function sleepSec(sec: number): Promise<void> {
    if (typeof (Application as unknown as { sleep?: unknown }).sleep === 'function') {
        return (Application as unknown as { sleep: (s: number) => Promise<void> }).sleep(sec);
    }
    if (typeof setTimeout === 'function') return new Promise(r => setTimeout(r, sec * 1000));
}

export class NovelSource {
    private reqQueue: Promise<void> = Promise.resolve();
    private cachedUa = '';
    private readonly pageCache = new Map<string, { ts: number; node: Node }>();
    private readonly chaptersCache = new Map<string, { ts: number; items: Chapter[] }>();

    constructor(private readonly site: NovelSite) {}
    async initialise(): Promise<void> {
        try { this.cachedUa = await Application.getDefaultUserAgent(); } catch {}
    }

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
        const url = this.absolute(path);
        const now = Date.now();
        const hit = this.pageCache.get(url);
        if (hit && now - hit.ts < 120000) return hit.node;

        const run = this.reqQueue.then(async () => {
            if (!this.cachedUa) {
                try { this.cachedUa = await Application.getDefaultUserAgent(); } catch {}
            }
            const request = {
                url,
                method: 'GET' as const,
                headers: {
                    Referer: this.site.base + '/',
                    ...(this.cachedUa ? { 'User-Agent': this.cachedUa } : {}),
                },
            };

            let response: { status: number; headers?: Record<string, string> } | undefined;
            let data: ArrayBuffer | undefined;
            for (let attempt = 0; attempt < 3; attempt++) {
                try {
                    [response, data] = await Application.scheduleRequest(request);
                } catch {
                    await sleepSec(1 + attempt);
                    continue;
                }
                if (response.status === 429 || response.status === 503) {
                    const ra = Number(response.headers?.['retry-after'] ?? response.headers?.['Retry-After']);
                    const waitSec = !isNaN(ra) && ra > 0 && ra <= 15 ? ra : 2.0 * (attempt + 1);
                    await sleepSec(waitSec);
                    continue;
                }
                break;
            }
            if (!response || !data) throw new Error(this.site.id + ': Request failed');
            if (response.status < 200 || response.status >= 300) throw new Error(this.site.id + ': HTTP ' + response.status);
            const node = parse(Application.arrayBufferToUTF8String(data)) as unknown as Node;
            this.pageCache.set(url, { ts: Date.now(), node });
            await sleepSec(0.15);
            return node;
        });

        this.reqQueue = run.then(() => undefined, () => undefined);
        return run;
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
            let subtitle: string | undefined;
            let parent = a.parentNode;
            for (let depth = 0; parent && depth < 4; depth++, parent = parent.parentNode) {
                const rawText = text(parent).replace(/\s+/g, ' ').trim();
                if (rawText.length > 600) break;
                const stat = rawText.match(/[\d.,]+\s*(?:[KMB]?\s*lượt (?:đọc|xem)|người theo dõi)/i)?.[0];
                const chap = rawText.match(/Chương\s*\d+(?:\.\d+)?/i)?.[0];
                if (stat || chap) {
                    subtitle = [stat, chap].filter(Boolean).join(' · ');
                    break;
                }
            }
            if (!previous || (previous.imageUrl.includes('/static/icon.png') && src)) {
                items.set(path, { mangaId: path, title, imageUrl, ...(subtitle ? { subtitle } : {}) });
            }
        }
        return Array.from(items.values());
    }
    async getDiscoverSections(): Promise<DiscoverSection[]> {
        if (this.site.kind === 'yy') return [];
        const sections = CATEGORY_SECTIONS[this.site.kind];
        return [
            ...sections.map(([title], index) => ({
                id: String(index),
                title,
                type: index === 0 ? DiscoverSectionType.featured : DiscoverSectionType.simpleCarousel,
            })),
            { id: 'genres', title: 'Thể Loại', type: DiscoverSectionType.genres },
        ];
    }
    async getDiscoverSectionItems(section: DiscoverSection, metadata?: unknown): Promise<PagedResults<DiscoverSectionItem>> {
        if (this.site.kind === 'yy') return { items: [] };
        if (section.id === 'genres') {
            const genreList = this.site.kind === 'hh' ? ALL_HH_GENRES : CATEGORY_SECTIONS[this.site.kind];
            return {
                items: [...genreList]
                    .sort((a, b) => a[0].localeCompare(b[0], 'vi', { sensitivity: 'base' }))
                    .map(([name, slug]) => ({
                        type: 'genresCarouselItem' as const,
                        name,
                        searchQuery: { title: '', filters: [{ id: 'genre', value: slug }] },
                    })),
            };
        }
        const slug = CATEGORY_SECTIONS[this.site.kind][Number(section.id)]?.[1];
        if (!slug) return { items: [] };
        const number = typeof metadata === 'number' && Number.isSafeInteger(metadata) && metadata > 0 ? metadata : 1;
        const xalo = this.site.kind === 'xalo';
        const path = xalo
            ? '/the-loai/' + (number > 1 ? 'P' + number + '/' : '') + slug + '.html?sort=2&status=0'
            : '/the-loai/' + slug + '/' + (number > 1 ? 'page/' + number + '/' : '');
        const root = await this.page(path);
        const isFeatured = section.id === '0';
        const items: DiscoverSectionItem[] = this.cards(root).map(x => isFeatured
            ? {
                type: 'featuredCarouselItem' as const, mangaId: x.mangaId, title: x.title, imageUrl: x.imageUrl,
                ...(x.subtitle ? { supertitle: x.subtitle } : {}),
            }
            : {
                type: 'simpleCarouselItem' as const, mangaId: x.mangaId, title: x.title, imageUrl: x.imageUrl,
                ...(x.subtitle ? { subtitle: x.subtitle } : {}),
            });
        const next = xalo ? '/the-loai/P' + (number + 1) + '/' + slug + '.html'
            : '/the-loai/' + slug + '/page/' + (number + 1) + '/';
        const hasNext = find(root, n => n.tagName === 'a' && this.local(attr(n, 'href')) === next).length > 0;
        return items.length && hasNext ? { items, metadata: number + 1 } : { items };
    }
    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return this.site.kind === 'xalo'
            ? [{ id: '2', label: 'Mới cập nhật' }, { id: '3', label: 'Xem nhiều' }]
            : [];
    }
    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>): Promise<AdvancedSearchForm> {
        const list = this.site.kind === 'yy' ? [] : (this.site.kind === 'hh' ? ALL_HH_GENRES : CATEGORY_SECTIONS[this.site.kind]);
        return new GenreSearchForm(
            list.map(([title, id]) => ({ id, title })),
            typeof query.metadata?.genre === 'string' ? query.metadata.genre : undefined,
        );
    }
    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata: unknown, sortingOption?: { id: string }): Promise<PagedResults<SearchResultItem>> {
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const genre = typeof query.metadata?.genre === 'string' ? query.metadata.genre : '';
        if (genre && !query.title?.trim()) {
            const xalo = this.site.kind === 'xalo';
            const sortId = sortingOption?.id || '2';
            const path = xalo
                ? '/the-loai/' + (page > 1 ? 'P' + page + '/' : '') + genre + '.html?sort=' + sortId + '&status=0'
                : '/the-loai/' + genre + '/' + (page > 1 ? 'page/' + page + '/' : '');
            const root = await this.page(path);
            const items = this.cards(root);
            const nextUrl = xalo ? '/the-loai/P' + (page + 1) + '/' + genre + '.html'
                : '/the-loai/' + genre + '/page/' + (page + 1) + '/';
            const hasNext = find(root, n => n.tagName === 'a' && this.local(attr(n, 'href')) === nextUrl).length > 0;
            return hasNext && items.length ? { items, metadata: page + 1 } : { items };
        }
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
        const cached = this.chaptersCache.get(path);
        if (cached && Date.now() - cached.ts < 180000) return cached.items;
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
            if (this.site.kind === 'yy' || this.site.kind === 'hh') {
                const pattern = path.replace(/\/$/, '') + '/chuong-';
                let max = 0;
                for (const a of find(root, n => n.tagName === 'a')) {
                    const link = this.local(attr(a, 'href')).replace(/\/$/, '');
                    if (!link.startsWith(pattern)) continue;
                    const n = Number(link.slice(pattern.length));
                    if (Number.isInteger(n) && n > max && n <= 30000) max = n;
                }
                // For TruyenYY and TruyenHH, page 1 exposes "Chương mới nhất" (/chuong-N/).
                // When chapters are numbered sequentially, generate 1..max in 1 request to avoid 429.
                if (this.site.kind === 'yy' || max > 50) {
                    const trailingSlash = this.site.kind === 'hh' ? '/' : '';
                    for (let n = 1; n <= max; n++) add(pattern + n + trailingSlash, 'Chương ' + n, n);
                    break;
                }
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
        }
        if (!chapters.size) throw new Error('Không tìm thấy danh sách chương');
        const result = Array.from(chapters.values()).sort((a, b) => b.chapNum - a.chapNum);
        this.chaptersCache.set(path, { ts: Date.now(), items: result });
        return result;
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
