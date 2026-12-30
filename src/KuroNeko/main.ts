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
import { Parser } from './KuroNekoParser';
import { DEFAULT_BASE_URL } from './KuroNekoSetting';

installLegacyAppShim();

const PRIVATE_SECTION_QUERY = 'tim-kiem?sort=-updated_at&filter%5Bstatus%5D=2,1&filter%5Baccept_genres%5D=6&filter%5Breject_genres%5D=157,168';
const parser = new Parser();
const cookieStorageInterceptor = new CookieStorageInterceptor({ storage: 'stateManager' });
let cachedUserAgent = '';
let cachedGenres: { id: string; title: string }[] = [];

class KuroNekoInterceptor extends PaperbackInterceptor {
    constructor() {
        super('kuroneko_interceptor');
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

const interceptor = new KuroNekoInterceptor();

async function fetchDoc(url: string): Promise<cheerio.CheerioAPI> {
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
    const cookies = cookieStorageInterceptor.cookiesForUrl(url);
    const cookieHeader = cookies.length ? cookies.map(c => `${c.name}=${c.value}`).join('; ') : undefined;
    const [res, data] = await Application.scheduleRequest({
        url,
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
    if (res.status < 200 || res.status >= 300 || !html) {
        throw new Error(`KuroNeko: HTTP ${res.status}`);
    }
    return cheerio.load(html);
}

async function ensureGenres(): Promise<{ id: string; title: string }[]> {
    if (cachedGenres.length > 0) return cachedGenres;
    try {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/tim-kiem`);
        const tagSections = parser.parseTags($) as any[];
        const items: { id: string; title: string }[] = [];
        for (const sec of tagSections) {
            for (const t of sec.tags ?? []) {
                if (t.id && t.label) items.push({ id: String(t.id), title: String(t.label) });
            }
        }
        cachedGenres = items;
        return items;
    } catch {
        return [];
    }
}

class KuroNekoExtension {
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
            { id: 'top', title: 'Top Nổi Bật', type: DiscoverSectionType.featured },
            { id: 'latest', title: 'Mới Cập Nhật', type: DiscoverSectionType.simpleCarousel },
            { id: 'popular', title: 'Xem Nhiều Nhất', type: DiscoverSectionType.simpleCarousel },
            { id: 'newest', title: 'Truyện Mới Nhất', type: DiscoverSectionType.simpleCarousel },
            { id: 'private', title: 'Private Section', type: DiscoverSectionType.simpleCarousel },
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
        if (section.id === 'top') {
            const $ = await fetchDoc(`${baseUrl}/`);
            return { items: to09CarouselItems(parser.parseCarousel($, baseUrl) as any[], true) };
        }

        let url: string;
        if (section.id === 'latest') url = page === 1 ? `${baseUrl}/` : `${baseUrl}/danh-sach?page=${page}`;
        else if (section.id === 'popular') url = `${baseUrl}/tim-kiem?sort=-views&page=${page}`;
        else if (section.id === 'newest') url = `${baseUrl}/tim-kiem?sort=-created_at&page=${page}`;
        else if (section.id === 'private') url = `${baseUrl}/${PRIVATE_SECTION_QUERY}&page=${page}`;
        else return { items: [] };

        const $ = await fetchDoc(url);
        const items = to09CarouselItems(parser.parseMangaCards($, baseUrl) as any[], false);
        const hasNext = parser.hasNextPage($, page);
        return hasNext && items.length > 0 ? { items, metadata: page + 1 } : { items };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: '-updated_at', label: 'Mới cập nhật' },
            { id: '-views', label: 'Xem nhiều nhất' },
            { id: '-created_at', label: 'Truyện mới nhất' },
        ];
    }

    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        const genres = await ensureGenres();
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
        const included = Array.isArray(query.metadata?.genres) ? query.metadata.genres.map(String) : [];
        const excluded = Array.isArray(query.metadata?.exclude) ? query.metadata.exclude.map(String) : [];
        const numericIncluded = included.filter(id => /^\d+$/.test(id));
        const slugIncluded = included.filter(id => !/^\d+$/.test(id));
        const sort = sortingOption?.id || '-updated_at';

        let url: string;
        if (!query.title?.trim() && numericIncluded.length === 0 && excluded.length === 0 && slugIncluded.length > 0) {
            url = `${baseUrl}/the-loai/${encodeURIComponent(slugIncluded[0])}?sort=${encodeURIComponent(sort)}&page=${page}`;
        } else {
            const params: string[] = [`sort=${encodeURIComponent(sort)}`, `page=${page}`];
            if (query.title?.trim()) params.push(`keyword=${encodeURIComponent(query.title.trim())}`);
            if (numericIncluded.length > 0) params.push(`filter%5Baccept_genres%5D=${numericIncluded.join(',')}`);
            if (excluded.length > 0) params.push(`filter%5Breject_genres%5D=${excluded.join(',')}`);
            url = `${baseUrl}/tim-kiem?${params.join('&')}`;
        }

        const $ = await fetchDoc(url);
        const items = to09SearchItems(parser.parseMangaCards($, baseUrl) as any[]);
        const hasNext = parser.hasNextPage($, page);
        return hasNext && items.length > 0 ? { items, metadata: page + 1 } : { items };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/truyen/${mangaId}`);
        return to09SourceManga(parser.parseMangaDetails($, mangaId, baseUrl), ContentRating.ADULT, `${baseUrl}/truyen/${mangaId}`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/truyen/${sourceManga.mangaId}`);
        return to09Chapters(parser.parseChapters($, sourceManga.mangaId) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/truyen/${chapter.sourceManga.mangaId}/${chapter.chapterId}`);
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages: parser.parseChapterDetails($, baseUrl),
        };
    }
}

export const KuroNeko = expose09Extension(new KuroNekoExtension());
