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
    to09CarouselItems,
    to09Chapters,
    to09SearchItems,
    to09SourceManga,
} from '../native09Common';
import { Parser } from './GocTruyenTranhParser';
import { DEFAULT_BASE_URL } from './GocTruyenTranhSetting';

installLegacyAppShim();

const Auth = 'Bearer eyJhbGciOiJIUzUxMiJ9.eyJzdWIiOiJqbmkgcHJhdHR2b25kYSIsImNvbWljSWRzIjpbXSwicm9sZUlkIjpudWxsLCJncm91cElkIjpudWxsLCJhZG1pbiI6ZmFsc2UsInJhbmsiOjAsInBlcm1pc3Npb24iOltdLCJpZCI6IjAwMDExNjg0MzkiLCJ0ZWFtIjpmYWxzZSwiaWF0IjoxNzY3ODAzNDc4LCJlbWFpbCI6Im51bGwifQ.eWFypaV4dDZ_R5J9Gf0HqkbLaQDWCVwuja4yJJafl6KmPgaRk9TRHHX-0X94rP6xQtpeZRS25RNjOT0RpIdffg';
const parser = new Parser();
const cookieStorageInterceptor = new CookieStorageInterceptor({ storage: 'stateManager' });
let cachedUserAgent = '';
let cachedGenres: { id: string; title: string }[] = [];

function cleanMangaId(mangaId: string): { nameEn: string; comicId: string } {
    const cleaned = mangaId.replace(/^https?:\/\/[^/]+\/truyen\//i, '');
    const [nameEn = '', comicId = ''] = cleaned.split('::');
    return { nameEn, comicId };
}

class GocTruyenTranhInterceptor extends PaperbackInterceptor {
    constructor() {
        super('goctruyentranh_interceptor');
    }

    override async interceptRequest(request: Request): Promise<Request> {
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL) + '/';
        await cookieStorageInterceptor.interceptRequest(request);
        const cookies = cookieStorageInterceptor.cookiesForUrl(request.url);
        const cookieHeader = cookies.length ? cookies.map(c => `${c.name}=${c.value}`).join('; ') : undefined;
        if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
        const hasReferer = Boolean(request.headers?.['referer'] || request.headers?.['Referer']);
        request.headers = {
            ...(hasReferer ? {} : { Referer: domain }),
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

const interceptor = new GocTruyenTranhInterceptor();

async function fetchRaw(url: string, opts?: { method?: 'GET' | 'POST'; headers?: Record<string, string>; body?: string }): Promise<{ text: string; headers: Record<string, any> }> {
    const domain = getStoredBaseUrl(DEFAULT_BASE_URL) + '/';
    if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
    const cookies = cookieStorageInterceptor.cookiesForUrl(url);
    const cookieHeader = cookies.length ? cookies.map(c => `${c.name}=${c.value}`).join('; ') : undefined;
    const [res, data] = await Application.scheduleRequest({
        url,
        method: opts?.method ?? 'GET',
        headers: {
            Referer: domain,
            'User-Agent': cachedUserAgent,
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
            ...(opts?.headers ?? {}),
        },
        ...(opts?.body ? { body: opts.body } : {}),
    });
    const text = Application.arrayBufferToUTF8String(data);
    detectRedirectOrigin({ responseUrl: (res as any)?.url, html: text }, getStoredBaseUrl(DEFAULT_BASE_URL));
    if (res.status === 403 || res.status === 503 || text.includes('Just a moment...') || text.includes('cf-challenge')) {
        throw new CloudflareError({
            url: `${domain}trang-chu`,
            method: 'GET',
            headers: { Referer: domain, 'User-Agent': cachedUserAgent },
        });
    }
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`GocTruyenTranh: HTTP ${res.status}`);
    }
    return { text, headers: res.headers ?? {} };
}

async function ensureGenres(): Promise<{ id: string; title: string }[]> {
    if (cachedGenres.length > 0) return cachedGenres;
    try {
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL) + '/';
        const { text } = await fetchRaw(`${domain}api/category`);
        const tagSections = parser.parseTags(JSON.parse(text)) as any[];
        const items: { id: string; title: string }[] = [];
        for (const sec of tagSections) {
            for (const t of sec.tags ?? []) {
                if (t.id && t.label) items.push({ id: String(t.id), title: String(t.label) });
            }
        }
        cachedGenres = items;
        return items;
    } catch {
        return cachedGenres;
    }
}

class GocTruyenTranhExtension {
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
            { id: 'hot', title: 'TRUYỆN HOT NHẤT', type: DiscoverSectionType.featured },
            { id: 'new_added', title: 'TRUYỆN MỚI', type: DiscoverSectionType.simpleCarousel },
            { id: 'new_updated', title: 'TRUYỆN CẬP NHẬT GẦN ĐÂY', type: DiscoverSectionType.simpleCarousel },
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

        const domain = getStoredBaseUrl(DEFAULT_BASE_URL) + '/';
        const page = typeof metadata === 'number' && metadata >= 0 ? Math.floor(metadata) : 0;
        const ep = section.id === 'hot' ? 'view' : section.id === 'new_added' ? 'new' : 'recent';
        const { text } = await fetchRaw(`${domain}api/comic/search/${ep}?p=${page}`);
        const tiles = parser.parseViewMoreItems(JSON.parse(text), domain) as any[];
        const items = to09CarouselItems(tiles, section.id === 'hot' && page === 0);
        return items.length > 0 ? { items, metadata: page + 1 } : { items };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: 'recent', label: 'Mới cập nhật' },
            { id: 'view', label: 'Xem nhiều nhất' },
            { id: 'new', label: 'Truyện mới' },
        ];
    }

    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        const genres = await ensureGenres();
        return new AdvancedFilterForm(
            [{ id: 'genres', title: 'Thể Loại', items: genres, maxItemCount: 1 }],
            query.metadata as Record<string, unknown> | undefined,
        );
    }

    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata?: unknown, sortingOption?: { id: string }): Promise<PagedResults<SearchResultItem>> {
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL) + '/';
        const page = typeof metadata === 'number' && metadata >= 0 ? Math.floor(metadata) : 0;
        const genres = Array.isArray(query.metadata?.genres) ? query.metadata.genres.map(String) : [];

        if (query.title?.trim()) {
            const { text } = await fetchRaw(encodeURI(`${domain}api/comic/search?name=${query.title.trim()}`));
            return { items: to09SearchItems(parser.parseSearchResults(JSON.parse(text), domain) as any[]) };
        }
        if (genres[0]) {
            const { text } = await fetchRaw(`${domain}api/comic/search/category?p=${page}&value=${encodeURIComponent(genres[0])}`);
            const items = to09SearchItems(parser.parseSearchResults(JSON.parse(text), domain) as any[]);
            return items.length > 0 ? { items, metadata: page + 1 } : { items };
        }

        const ep = sortingOption?.id || 'recent';
        const { text } = await fetchRaw(`${domain}api/comic/search/${ep}?p=${page}`);
        const items = to09SearchItems(parser.parseViewMoreItems(JSON.parse(text), domain) as any[]);
        return items.length > 0 ? { items, metadata: page + 1 } : { items };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL) + '/';
        const { nameEn } = cleanMangaId(mangaId);
        const { text } = await fetchRaw(`${domain}truyen/${nameEn}`);
        return to09SourceManga(parser.parseMangaDetails(cheerio.load(text), mangaId, domain), ContentRating.EVERYONE, `${domain}truyen/${nameEn}`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL) + '/';
        const { nameEn, comicId } = cleanMangaId(sourceManga.mangaId);
        let xToken = '';
        try {
            const r = await fetchRaw(`${domain}truyen/${nameEn}`);
            const sc = r.headers['set-cookie'] ?? r.headers['Set-Cookie'];
            xToken = Array.isArray(sc) ? sc.join('; ') : typeof sc === 'string' ? sc : '';
        } catch {
            // ignore
        }
        const { text } = await fetchRaw(`${domain}api/comic/${comicId}/chapter?offset=0&limit=-1`, {
            headers: xToken ? { 'x-token': xToken } : undefined,
        });
        return to09Chapters(parser.parseChapterList(JSON.parse(text)) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL) + '/';
        const { nameEn, comicId: mangaNumber } = cleanMangaId(chapter.sourceManga.mangaId);
        const chapMatch = chapter.chapterId.match(/chuong-([\d.]+)/i);
        const chapterNumber = chapMatch ? chapMatch[1] : (chapter.chapterId.split('-').pop() ?? chapter.chapterId);
        const chapterReferer = `${domain}truyen/${nameEn}/chuong-${chapterNumber}`;
        let xToken = '';
        try {
            const r = await fetchRaw(`${domain}truyen/${nameEn}`);
            const sc = r.headers['set-cookie'] ?? r.headers['Set-Cookie'];
            xToken = Array.isArray(sc) ? sc.join('; ') : typeof sc === 'string' ? sc : '';
        } catch {
            // ignore
        }

        const { text } = await fetchRaw(`${domain}api/chapter/loadAll`, {
            method: 'POST',
            headers: {
                Referer: chapterReferer,
                authorization: Auth,
                'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
                'x-requested-with': 'XMLHttpRequest',
                Accept: 'application/json, text/javascript, */*; q=0.01',
                ...(xToken ? { cookie: xToken } : {}),
            },
            body: `comicId=${mangaNumber}&chapterNumber=${chapterNumber}&nameEn=${nameEn}`,
        });
        const pages = parser.parseChapterDetails(JSON.parse(text), null, domain);
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages,
        };
    }
}

export const GocTruyenTranh = expose09Extension(new GocTruyenTranhExtension());
