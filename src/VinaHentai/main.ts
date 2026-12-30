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
import { Parser } from './VinaHentaiParser';
import { DEFAULT_BASE_URL } from './VinaHentaiSetting';

installLegacyAppShim();

const parser = new Parser();
const cookieStorageInterceptor = new CookieStorageInterceptor({ storage: 'stateManager' });
let cachedUserAgent = '';

function safeEncodeUrl(url: string): string {
    return /[^\x00-\x7F]/.test(url) ? encodeURI(url) : url;
}

class VinaHentaiInterceptor extends PaperbackInterceptor {
    constructor() {
        super('vinahentai_interceptor');
    }

    override async interceptRequest(request: Request): Promise<Request> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        request.url = safeEncodeUrl(request.url);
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

const interceptor = new VinaHentaiInterceptor();

async function fetchDoc(url: string): Promise<cheerio.CheerioAPI> {
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
    const cleanUrl = safeEncodeUrl(url);
    const cookies = cookieStorageInterceptor.cookiesForUrl(cleanUrl);
    const cookieHeader = cookies.length ? cookies.map(c => `${c.name}=${c.value}`).join('; ') : undefined;
    const [res, data] = await Application.scheduleRequest({
        url: cleanUrl,
        method: 'GET',
        headers: {
            Referer: `${baseUrl}/`,
            'User-Agent': cachedUserAgent,
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        },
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
        throw new Error(`VinaHentai: HTTP ${res.status}`);
    }
    detectRedirectOrigin({ responseUrl: (res as { url?: string }).url, html }, baseUrl);
    return cheerio.load(html);
}

function getGenreItems(): { id: string; title: string }[] {
    const tagSections = parser.getSearchTags() as any[];
    const items: { id: string; title: string }[] = [];
    for (const sec of tagSections) {
        for (const t of sec.tags ?? []) {
            if (t.id && t.label && !String(t.id).startsWith('author:')) {
                items.push({ id: String(t.id), title: String(t.label) });
            }
        }
    }
    return items;
}

class VinaHentaiExtension {
    async initialise(): Promise<void> {
        cachedUserAgent = await Application.getDefaultUserAgent();
        interceptor.registerInterceptor();
    }

    async saveCloudflareBypassCookies(cookies: Cookie[]): Promise<void> {
        for (const c of cookies) cookieStorageInterceptor.setCookie(c);
    }

    async cloudflareBypassCompleted(request: Request, cookies: Cookie[], _localStorage: Record<string, string>): Promise<void> {
        await this.saveCloudflareBypassCookies(cookies);
        detectRedirectOrigin({ responseUrl: request.url }, getStoredBaseUrl(DEFAULT_BASE_URL));
    }

    async getSettingsForm() {
        return new DomainSettingsForm(DEFAULT_BASE_URL);
    }

    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return [
            { id: 'hot', title: 'Truyện HOT', type: DiscoverSectionType.featured },
            { id: 'latest', title: 'Truyện Hentai Mới', type: DiscoverSectionType.simpleCarousel },
            { id: 'week', title: 'Top Tuần', type: DiscoverSectionType.simpleCarousel },
            { id: 'month', title: 'Top Tháng', type: DiscoverSectionType.simpleCarousel },
            { id: 'private', title: 'Bộ Sưu Tập Riêng', type: DiscoverSectionType.simpleCarousel },
            { id: 'private2', title: 'Bộ Sưu Tập Riêng 2', type: DiscoverSectionType.simpleCarousel },
            { id: 'private3', title: 'Bộ Sưu Tập Riêng 3', type: DiscoverSectionType.simpleCarousel },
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
        let url = `${baseUrl}/danh-sach?page=${page}`;
        if (section.id === 'hot' || section.id === 'latest') {
            url = page === 1 ? baseUrl : `${baseUrl}/danh-sach?page=${page}`;
        } else if (section.id === 'private' || section.id === 'private2' || section.id === 'private3') {
            const sortParam = section.id === 'private2' ? '&sort=viewNumber' : section.id === 'private3' ? '&sort=likeNumber' : '';
            url = `${baseUrl}/tim-kiem/nang-cao?apply=1&excludeGenres=yaoi,trap,futanari,furry&includeGenres=anal,khong-che&page=${page}${sortParam}`;
        } else if (section.id === 'week') {
            url = `${baseUrl}/bang-xep-hang/truyen?period=weekly&page=${page}`;
        } else if (section.id === 'month') {
            url = `${baseUrl}/bang-xep-hang/truyen?period=monthly&page=${page}`;
        }

        const $ = await fetchDoc(url);
        let tiles: any[];
        if (section.id === 'hot' && page === 1) {
            tiles = parser.parseSection($, 'hot');
        } else if (section.id === 'latest' && page === 1) {
            tiles = parser.parseSection($, 'mới');
        } else {
            tiles = parser.parseHomePage($);
        }

        const items = to09CarouselItems(tiles, section.id === 'hot');
        const isLast = items.length === 0 || parser.isLastPage($, page);
        return isLast ? { items } : { items, metadata: page + 1 };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: '', label: 'Mới cập nhật' },
            { id: 'viewNumber', label: 'Xem nhiều' },
            { id: 'likeNumber', label: 'Thích nhiều' },
        ];
    }

    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        const genres = getGenreItems();
        return new AdvancedFilterForm(
            [
                { id: 'genres', title: 'Bao gồm thể loại', items: genres, maxItemCount: 5 },
                { id: 'exclude', title: 'Loại trừ thể loại', items: genres, maxItemCount: 5 },
            ],
            query.metadata as Record<string, unknown> | undefined,
        );
    }

    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata?: unknown, sortingOption?: { id: string }): Promise<PagedResults<SearchResultItem>> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const inc = Array.isArray(query.metadata?.genres) ? query.metadata.genres.map(String) : [];
        const exc = Array.isArray(query.metadata?.exclude) ? query.metadata.exclude.map(String) : [];
        const sort = sortingOption?.id ? `&sort=${encodeURIComponent(sortingOption.id)}` : '';

        let url: string;
        const kw = query.title?.trim() ?? '';
        if (inc.length > 0 || exc.length > 0) {
            if (inc.length === 1 && exc.length === 0 && !kw && !sort) {
                url = inc[0].startsWith('author:')
                    ? `${baseUrl}/tac-gia/${inc[0].replace('author:', '')}?page=${page}`
                    : `${baseUrl}/genres/${inc[0]}?page=${page}`;
            } else {
                const qParam = kw ? `&q=${encodeURIComponent(kw)}` : '';
                url = `${baseUrl}/search/advanced?apply=1&includeGenres=${encodeURIComponent(inc.join(','))}&excludeGenres=${encodeURIComponent(exc.join(','))}${qParam}&page=${page}${sort}`;
            }
        } else if (kw) {
            url = `${baseUrl}/tim-kiem?q=${encodeURIComponent(kw)}&page=${page}`;
        } else {
            url = `${baseUrl}/danh-sach?page=${page}${sort}`;
        }

        const $ = await fetchDoc(url);
        const items = to09SearchItems(parser.parseHomePage($) as any[]);
        const isLast = items.length === 0 || parser.isLastPage($, page);
        return isLast ? { items } : { items, metadata: page + 1 };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/truyen-hentai/${mangaId}`);
        return to09SourceManga(parser.parseMangaDetails($, mangaId), ContentRating.ADULT, safeEncodeUrl(`${baseUrl}/truyen-hentai/${mangaId}`));
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/truyen-hentai/${sourceManga.mangaId}`);
        return to09Chapters(parser.parseChapters($, sourceManga.mangaId) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/truyen-hentai/${chapter.sourceManga.mangaId}/${chapter.chapterId}`);
        const pages = parser.parseChapterPages($);
        if (pages.length === 0) {
            throw new Error(`No pages found for chapter ${chapter.chapterId}`);
        }
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages,
        };
    }
}

export const VinaHentai = expose09Extension(new VinaHentaiExtension());
