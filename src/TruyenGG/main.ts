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
import { Parser } from './TruyenGGParser';
import { DEFAULT_BASE_URL } from './TruyenGGSetting';

installLegacyAppShim();

const parser = new Parser();
const cookieStorageInterceptor = new CookieStorageInterceptor({ storage: 'stateManager' });
let cachedUserAgent = '';

class TruyenGGInterceptor extends PaperbackInterceptor {
    constructor() {
        super('truyengg_interceptor');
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

const interceptor = new TruyenGGInterceptor();
let cachedGenres: { id: string; title: string }[] = [];

async function fetchDoc(url: string, opts?: { method?: 'GET' | 'POST'; headers?: Record<string, string>; body?: string }): Promise<cheerio.CheerioAPI> {
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
    const cookies = cookieStorageInterceptor.cookiesForUrl(url);
    const cookieHeader = cookies.length ? cookies.map(c => `${c.name}=${c.value}`).join('; ') : undefined;
    const [res, data] = await Application.scheduleRequest({
        url,
        method: opts?.method ?? 'GET',
        headers: {
            Referer: `${baseUrl}/`,
            'User-Agent': cachedUserAgent,
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
            ...(opts?.headers ?? {}),
        },
        ...(opts?.body ? { body: opts.body } : {}),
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
        throw new Error(`TruyenGG: HTTP ${res.status}`);
    }
    return cheerio.load(html);
}

async function ensureGenres(): Promise<{ id: string; title: string }[]> {
    if (cachedGenres.length > 0) return cachedGenres;
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    const $ = await fetchDoc(baseUrl);
    const tagSections = parser.parseTags($) as any[];
    const items: { id: string; title: string }[] = [];
    for (const sec of tagSections) {
        for (const t of sec.tags ?? []) {
            if (t.id && t.label) items.push({ id: String(t.id), title: String(t.label) });
        }
    }
    cachedGenres = items;
    return items;
}

class TruyenGGExtension {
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
            { id: 'hot', title: 'Truyện HOT', type: DiscoverSectionType.featured },
            { id: 'latest', title: 'Mới Cập Nhật', type: DiscoverSectionType.simpleCarousel },
            { id: 'top_manhwa', title: 'Top Manhwa', type: DiscoverSectionType.simpleCarousel },
            { id: 'top_manhua', title: 'Top Manhua', type: DiscoverSectionType.simpleCarousel },
            { id: 'top_manga', title: 'Top Manga', type: DiscoverSectionType.simpleCarousel },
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

        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        let url = '';
        if (section.id === 'hot') {
            url = page === 1 ? `${baseUrl}/truyen-yeu-thich.html` : `${baseUrl}/truyen-yeu-thich/trang-${page}.html`;
        } else if (section.id === 'latest') {
            url = page === 1 ? `${baseUrl}/truyen-moi-cap-nhat.html` : `${baseUrl}/truyen-moi-cap-nhat/trang-${page}.html`;
        } else if (section.id === 'top_manhwa') {
            url = page === 1 ? `${baseUrl}/the-loai/manhwa-49.html?sort=4` : `${baseUrl}/the-loai/manhwa-49/trang-${page}.html?sort=4`;
        } else if (section.id === 'top_manhua') {
            url = page === 1 ? `${baseUrl}/the-loai/manhua-35.html?sort=4` : `${baseUrl}/the-loai/manhua-35/trang-${page}.html?sort=4`;
        } else if (section.id === 'top_manga') {
            url = page === 1 ? `${baseUrl}/the-loai/manga-469.html?sort=4` : `${baseUrl}/the-loai/manga-469/trang-${page}.html?sort=4`;
        }
        if (!url) return { items: [] };

        const $ = await fetchDoc(url);
        const tiles = parser.parseCards($) as any[];
        const items = to09CarouselItems(tiles, section.id === 'hot');
        const isLast = items.length === 0 || parser.isLastPage($, page);
        return isLast ? { items } : { items, metadata: page + 1 };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: '0', label: 'Mới cập nhật' },
            { id: '4', label: 'Xem nhiều' },
            { id: '2', label: 'Theo dõi nhiều' },
            { id: '1', label: 'Truyện mới' },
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
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);

        if (query.title?.trim()) {
            const $ = await fetchDoc(`${baseUrl}/frontend/search/search`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                    'X-Requested-With': 'XMLHttpRequest',
                },
                body: `search=${encodeURIComponent(query.title.trim())}`,
            });
            return { items: to09SearchItems(parser.parseSearchAjax($) as any[]) };
        }

        const genresArr = Array.isArray(query.metadata?.genres) ? query.metadata.genres : [];
        const tagId = genresArr[0] ? String(genresArr[0]) : '';
        if (tagId) {
            const sort = sortingOption?.id ? `?sort=${encodeURIComponent(sortingOption.id)}` : '';
            const url = page === 1
                ? `${baseUrl}/the-loai/${tagId}.html${sort}`
                : `${baseUrl}/the-loai/${tagId}/trang-${page}.html${sort}`;
            const $ = await fetchDoc(url);
            const items = to09SearchItems(parser.parseCards($) as any[]);
            const isLast = items.length === 0 || parser.isLastPage($, page);
            return isLast ? { items } : { items, metadata: page + 1 };
        }

        const sort = sortingOption?.id ? `?sort=${encodeURIComponent(sortingOption.id)}` : '';
        const url = page === 1 ? `${baseUrl}/truyen-moi-cap-nhat.html${sort}` : `${baseUrl}/truyen-moi-cap-nhat/trang-${page}.html${sort}`;
        const $ = await fetchDoc(url);
        const items = to09SearchItems(parser.parseCards($) as any[]);
        const isLast = items.length === 0 || parser.isLastPage($, page);
        return isLast ? { items } : { items, metadata: page + 1 };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/truyen-tranh/${mangaId}`);
        return to09SourceManga(parser.parseMangaDetails($, mangaId), ContentRating.EVERYONE, `${baseUrl}/truyen-tranh/${mangaId}`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/truyen-tranh/${sourceManga.mangaId}`);
        return to09Chapters(parser.parseChapterList($) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/truyen-tranh/${chapter.chapterId}`);
        const pages = parser.parseChapterDetails($);
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages,
        };
    }
}

export const TruyenGG = expose09Extension(new TruyenGGExtension());
