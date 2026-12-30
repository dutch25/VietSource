import {
    CloudflareError,
    ContentRating,
    CookieStorageInterceptor,
    DiscoverSectionType,
    PaperbackInterceptor,
    type Chapter,
    type ChapterDetails,
    type Cookie,
    type DiscoverSection,
    type DiscoverSectionItem,
    type PagedResults,
    type Request,
    type Response,
    type SearchQuery,
    type SearchResultItem,
    type SourceManga,
} from '@paperback/types';
import * as cheerio from 'cheerio';
import {
    AdvancedFilterForm,
    detectRedirectOrigin,
    DomainSettingsForm,
    expose09Extension,
    getStoredBaseUrl,
    installLegacyAppShim,
    probeNextNumberedDomain,
    to09CarouselItems,
    to09Chapters,
    to09SearchItems,
    to09SourceManga,
} from '../native09Common';
import { Parser } from './LuotTruyenParser';

installLegacyAppShim();

const DEFAULT_BASE_URL = 'https://luottruyen16.com';
const parser = new Parser();
const cookieStorageInterceptor = new CookieStorageInterceptor({ storage: 'stateManager' });
let cachedUserAgent = '';
let cachedGenres: { id: string; title: string }[] = [];

function isLastPage($: cheerio.CheerioAPI): boolean {
    const lastPage = Number($('ul.pagination > li.page-item:not(:has(a[rel="next"])) a').last().text().trim());
    const currentPage = Number($('ul.pagination > li.active').text().trim());
    return currentPage >= lastPage;
}

class LuotTruyenInterceptor extends PaperbackInterceptor {
    constructor() {
        super('luottruyen_interceptor');
    }

    override async interceptRequest(request: Request): Promise<Request> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        await cookieStorageInterceptor.interceptRequest(request);
        const cookies = cookieStorageInterceptor.cookiesForUrl(request.url);
        const cookieHeader = cookies.length ? cookies.map(c => `${c.name}=${c.value}`).join('; ') : undefined;
        if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
        request.headers = {
            Referer: `${baseUrl}/`,
            'User-Agent': cachedUserAgent,
            ...(request.headers ?? {}),
            ...(cookieHeader && !request.headers?.Cookie && !request.headers?.cookie ? { Cookie: cookieHeader } : {}),
        };
        return request;
    }

    override async interceptResponse(request: Request, response: Response, data: ArrayBuffer): Promise<ArrayBuffer> {
        return cookieStorageInterceptor.interceptResponse(request, response, data);
    }
}

const interceptor = new LuotTruyenInterceptor();

async function fetchDoc(url: string, opts?: { method?: 'GET' | 'POST'; headers?: Record<string, string>; body?: string }): Promise<cheerio.CheerioAPI> {
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
    const doReq = (targetUrl: string, origin: string) => {
        const cookies = cookieStorageInterceptor.cookiesForUrl(targetUrl);
        const cookieHeader = cookies.length ? cookies.map(c => `${c.name}=${c.value}`).join('; ') : undefined;
        return Application.scheduleRequest({
            url: targetUrl,
            method: opts?.method ?? 'GET',
            headers: {
                Referer: `${origin}/`,
                'User-Agent': cachedUserAgent,
                ...(cookieHeader ? { Cookie: cookieHeader } : {}),
                ...(opts?.headers ?? {}),
            },
            ...(opts?.body ? { body: opts.body } : {}),
        });
    };

    let res: any;
    let data: ArrayBuffer;
    try {
        [res, data] = await doReq(url, baseUrl);
    } catch (err) {
        const nextDomain = await probeNextNumberedDomain(baseUrl, async (candidate) => {
            const [r] = await doReq(`${candidate}/`, candidate);
            return r.status >= 200 && r.status < 400;
        });
        if (!nextDomain) throw err;
        [res, data] = await doReq(url.replace(baseUrl, nextDomain), nextDomain);
    }
    const html = Application.arrayBufferToUTF8String(data);
    detectRedirectOrigin({ responseUrl: res?.url, html }, baseUrl);
    if (res.status === 403 || res.status === 503 || html.includes('Just a moment...') || html.includes('cf-challenge')) {
        const latestBase = getStoredBaseUrl(DEFAULT_BASE_URL);
        throw new CloudflareError({
            url: `${latestBase}/`,
            method: 'GET',
            headers: { Referer: `${latestBase}/`, 'User-Agent': cachedUserAgent },
        });
    }
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`LuotTruyen: HTTP ${res.status}`);
    }
    return cheerio.load(html);
}

async function ensureGenres(): Promise<{ id: string; title: string }[]> {
    if (cachedGenres.length > 0) return cachedGenres;
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    const $ = await fetchDoc(`${baseUrl}/tim-truyen`);
    const tagSections = parser.parseTags($) as any[];
    const items: { id: string; title: string }[] = [];
    for (const sec of tagSections) {
        for (const t of sec.tags ?? []) {
            const idStr = String(t.id ?? '');
            if (idStr.startsWith('cate.') && t.label) {
                items.push({ id: idStr.slice(5), title: String(t.label) });
            }
        }
    }
    cachedGenres = items;
    return items;
}

class LuotTruyenExtension {
    async initialise(): Promise<void> {
        cachedUserAgent = await Application.getDefaultUserAgent();
        interceptor.registerInterceptor();
    }

    async saveCloudflareBypassCookies(cookies: Cookie[]): Promise<void> {
        for (const c of cookies) cookieStorageInterceptor.setCookie(c);
    }

    async cloudflareBypassCompleted(request: Request, cookies: Cookie[], _localStorage: Record<string, string>): Promise<void> {
        detectRedirectOrigin({ responseUrl: request?.url }, getStoredBaseUrl(DEFAULT_BASE_URL));
        await this.saveCloudflareBypassCookies(cookies);
    }

    async getSettingsForm() {
        return new DomainSettingsForm(DEFAULT_BASE_URL);
    }

    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return [
            { id: 'popular', title: 'TRUYỆN PHỔ BIẾN', type: DiscoverSectionType.featured },
            { id: 'latest', title: 'MỚI CẬP NHẬT', type: DiscoverSectionType.simpleCarousel },
            { id: 'full', title: 'TRUYỆN ĐÃ HOÀN THÀNH', type: DiscoverSectionType.simpleCarousel },
            { id: 'genres', title: 'Thể Loại', type: DiscoverSectionType.genres },
        ];
    }

    async getDiscoverSectionItems(section: DiscoverSection, metadata?: unknown): Promise<PagedResults<DiscoverSectionItem>> {
        if (section.id === 'genres') {
            const genres = await ensureGenres();
            return {
                items: [...genres].sort((a, b) => a.title.localeCompare(b.title, 'vi', { sensitivity: 'base' })).slice(0, 24).map(g => ({
                    type: 'genresCarouselItem' as const,
                    name: g.title,
                    searchQuery: { title: '', filters: [{ id: 'genres', value: { [g.id]: 'included' } }] },
                })),
            };
        }

        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        let url = `${baseUrl}/?page=${page}&typegroup=0`;
        if (section.id === 'popular') url = `${baseUrl}/tim-truyen?status=-1&sort=10&page=${page}`;
        else if (section.id === 'full') url = `${baseUrl}/tim-truyen?status=2&sort=10&page=${page}`;

        const $ = await fetchDoc(url);
        const tiles = parser.parseViewMoreItems($, section.id) as any[];
        const items = to09CarouselItems(tiles, section.id === 'popular');
        return !isLastPage($) && items.length > 0 ? { items, metadata: page + 1 } : { items };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: '10', label: 'Top all' },
            { id: '0', label: 'Ngày cập nhật' },
            { id: '15', label: 'Truyện mới' },
        ];
    }

    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        const genres = await ensureGenres();
        return new AdvancedFilterForm(
            [
                { id: 'genres', title: 'Thể Loại', items: genres, maxItemCount: 1 },
                {
                    id: 'status',
                    title: 'Trạng Thái',
                    items: [
                        { id: '-1', title: 'Tất cả' },
                        { id: '1', title: 'Đang tiến hành' },
                        { id: '2', title: 'Hoàn thành' },
                    ],
                    maxItemCount: 1,
                },
            ],
            query.metadata as Record<string, unknown> | undefined,
        );
    }

    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata?: unknown, sortingOption?: { id: string }): Promise<PagedResults<SearchResultItem>> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const genres = Array.isArray(query.metadata?.genres) ? query.metadata.genres.map(String) : [];
        const statusArr = Array.isArray(query.metadata?.status) ? query.metadata.status.map(String) : [];
        const cate = genres[0] || '';
        const status = statusArr[0] || '-1';
        const sort = sortingOption?.id || '10';

        const url = query.title?.trim()
            ? `${baseUrl}/tim-truyen?keyword=${encodeURIComponent(query.title.trim())}&page=${page}`
            : `${baseUrl}/tim-truyen/${cate}?sort=${sort}&status=${status}&page=${page}`;
        const $ = await fetchDoc(url);
        const items = to09SearchItems(parser.parseSearchResults($) as any[]);
        return !isLastPage($) && items.length > 0 ? { items, metadata: page + 1 } : { items };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/truyen-tranh/${mangaId}`);
        return to09SourceManga(parser.parseMangaDetails($, mangaId), ContentRating.MATURE, `${baseUrl}/truyen-tranh/${mangaId}`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const storyId = sourceManga.mangaId.split('-').pop() ?? '';
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/Story/ListChapterByStoryID`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                'X-Requested-With': 'XMLHttpRequest',
            },
            body: `StoryID=${encodeURIComponent(storyId)}`,
        });
        return to09Chapters(parser.parseChapterList($) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/truyen-tranh/${chapter.chapterId}`);
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages: parser.parseChapterDetails($),
        };
    }
}

export const LuotTruyen = expose09Extension(new LuotTruyenExtension());
