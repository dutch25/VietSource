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
    DomainSettingsForm,
    expose09Extension,
    getStoredBaseUrl,
    installLegacyAppShim,
    to09CarouselItems,
    to09Chapters,
    to09SearchItems,
    to09SourceManga,
} from '../native09Common';
import { Parser } from './TruyenTuoiThoParser';

installLegacyAppShim();

const DEFAULT_BASE_URL = 'https://truyentuoitho.com';
const PROXY_URL = 'https://nhentai-club-proxy.dutch25.workers.dev';
const parser = new Parser();
const cookieStorageInterceptor = new CookieStorageInterceptor({ storage: 'stateManager' });
let cachedUserAgent = '';

class TruyenTuoiThoInterceptor extends PaperbackInterceptor {
    constructor() {
        super('truyentuoitho_interceptor');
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

const interceptor = new TruyenTuoiThoInterceptor();

async function fetchDoc(url: string, method: 'GET' | 'POST' = 'GET', body?: string): Promise<cheerio.CheerioAPI> {
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
    const extraHeaders: Record<string, string> = method === 'POST'
        ? { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8' }
        : {};
    try {
        const [pRes, pData] = await Application.scheduleRequest({
            url: `${PROXY_URL}/?url=${encodeURIComponent(url)}`,
            method,
            headers: extraHeaders,
            ...(body ? { body } : {}),
        });
        const pHtml = Application.arrayBufferToUTF8String(pData);
        if (pRes.status === 200 && pHtml && !pHtml.includes('challenges.cloudflare.com') && !pHtml.includes('cf-challenge') && !pHtml.includes('Just a moment...')) {
            return cheerio.load(pHtml);
        }
    } catch {
        // Fallback to direct request
    }

    const cookies = cookieStorageInterceptor.cookiesForUrl(url);
    const cookieHeader = cookies.length ? cookies.map(c => `${c.name}=${c.value}`).join('; ') : undefined;
    const [res, data] = await Application.scheduleRequest({
        url,
        method,
        headers: {
            Referer: `${baseUrl}/`,
            'User-Agent': cachedUserAgent,
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
            ...extraHeaders,
        },
        ...(body ? { body } : {}),
    });
    const html = Application.arrayBufferToUTF8String(data);
    if (res.status === 403 || res.status === 503 || html.includes('Just a moment...') || html.includes('cf-challenge')) {
        throw new CloudflareError({
            url: `${baseUrl}/`,
            method: 'GET',
            headers: { Referer: `${baseUrl}/`, 'User-Agent': cachedUserAgent },
        });
    }
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`TruyenTuoiTho: HTTP ${res.status}`);
    }
    return cheerio.load(html);
}

function getGenreItems(): { id: string; title: string }[] {
    const tagSections = parser.getSearchTags() as any[];
    const items: { id: string; title: string }[] = [];
    for (const sec of tagSections) {
        for (const t of sec.tags ?? []) {
            if (t.id && t.label) items.push({ id: String(t.id), title: String(t.label) });
        }
    }
    return items;
}

class TruyenTuoiThoExtension {
    async initialise(): Promise<void> {
        cachedUserAgent = await Application.getDefaultUserAgent();
        interceptor.registerInterceptor();
    }

    async saveCloudflareBypassCookies(cookies: Cookie[]): Promise<void> {
        for (const c of cookies) cookieStorageInterceptor.setCookie(c);
    }

    async cloudflareBypassCompleted(_request: Request, cookies: Cookie[], _localStorage: Record<string, string>): Promise<void> {
        await this.saveCloudflareBypassCookies(cookies);
    }

    async getSettingsForm() {
        return new DomainSettingsForm(DEFAULT_BASE_URL);
    }

    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return [
            { id: 'latest', title: 'Mới Cập Nhật', type: DiscoverSectionType.featured },
            { id: 'views', title: 'Phổ Biến', type: DiscoverSectionType.simpleCarousel },
            { id: 'new', title: 'Truyện Mới', type: DiscoverSectionType.simpleCarousel },
            { id: 'trending', title: 'Trending', type: DiscoverSectionType.simpleCarousel },
            { id: 'genres', title: 'Thể Loại', type: DiscoverSectionType.genres },
        ];
    }

    async getDiscoverSectionItems(section: DiscoverSection, metadata?: unknown): Promise<PagedResults<DiscoverSectionItem>> {
        if (section.id === 'genres') {
            return {
                items: [...getGenreItems()].sort((a, b) => a.title.localeCompare(b.title, 'vi', { sensitivity: 'base' })).slice(0, 24).map(g => ({
                    type: 'genresCarouselItem' as const,
                    name: g.title,
                    searchQuery: { title: '', filters: [{ id: 'genres', value: { [g.id]: 'included' } }] },
                })),
            };
        }

        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const orderMap: Record<string, string> = { latest: 'latest', views: 'views', new: 'new-manga', trending: 'trending' };
        const order = orderMap[section.id] || 'latest';
        const $ = await fetchDoc(`${baseUrl}/manga/?m_orderby=${order}&page=${page}`);
        const items = to09CarouselItems(parser.parseHomePage($, PROXY_URL) as any[], section.id === 'latest');
        return items.length > 0 ? { items, metadata: page + 1 } : { items };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: 'latest', label: 'Mới cập nhật' },
            { id: 'views', label: 'Phổ biến' },
            { id: 'new-manga', label: 'Truyện mới' },
            { id: 'trending', label: 'Trending' },
        ];
    }

    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        return new AdvancedFilterForm(
            [{ id: 'genres', title: 'Thể Loại', items: getGenreItems(), maxItemCount: 1 }],
            query.metadata as Record<string, unknown> | undefined,
        );
    }

    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata?: unknown, sortingOption?: { id: string }): Promise<PagedResults<SearchResultItem>> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const genres = Array.isArray(query.metadata?.genres) ? query.metadata.genres.map(String) : [];
        const sort = sortingOption?.id ? `&m_orderby=${encodeURIComponent(sortingOption.id)}` : '';

        let url: string;
        if (genres[0]) {
            url = `${baseUrl}/manga-genre/${genres[0]}/page/${page}/?${sort.replace(/^&/, '')}`;
        } else if (query.title?.trim()) {
            url = `${baseUrl}/page/${page}/?s=${encodeURIComponent(query.title.trim())}&post_type=wp-manga${sort}`;
        } else {
            url = `${baseUrl}/manga/?page=${page}${sort || '&m_orderby=latest'}`;
        }

        const $ = await fetchDoc(url);
        const items = to09SearchItems(parser.parseHomePage($, PROXY_URL) as any[]);
        const hasNext = $('.nextpostslink, a.next.page-numbers, .wp-pagenavi a.next').length > 0;
        return hasNext && items.length > 0 ? { items, metadata: page + 1 } : { items };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/manga/${mangaId}/`);
        return to09SourceManga(parser.parseMangaDetails($, mangaId, PROXY_URL), ContentRating.EVERYONE, `${baseUrl}/manga/${mangaId}/`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        try {
            const $ajax = await fetchDoc(`${baseUrl}/manga/${sourceManga.mangaId}/ajax/chapters/`, 'POST');
            const chapters = parser.parseChapters($ajax, sourceManga.mangaId) as any[];
            if (chapters.length > 0) return to09Chapters(chapters, sourceManga);
        } catch {
            // Fallback to main page
        }
        const $ = await fetchDoc(`${baseUrl}/manga/${sourceManga.mangaId}/`);
        return to09Chapters(parser.parseChapters($, sourceManga.mangaId) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/manga/${chapter.sourceManga.mangaId}/${chapter.chapterId}/`);
        const pages = parser.parseChapterPages($, PROXY_URL);
        if (pages.length === 0) throw new Error(`No pages found for chapter ${chapter.chapterId}`);
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages,
        };
    }
}

export const TruyenTuoiTho = expose09Extension(new TruyenTuoiThoExtension());
