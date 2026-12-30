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
import { Tranh18Parser } from './Tranh18Parser';
import { DEFAULT_BASE_URL } from './Tranh18Setting';

installLegacyAppShim();

const PROXY_URL = 'https://nhentai-club-proxy.dutch25.workers.dev';
const parser = new Tranh18Parser();
const cookieStorageInterceptor = new CookieStorageInterceptor({ storage: 'stateManager' });
let cachedUserAgent = '';

class Tranh18Interceptor extends PaperbackInterceptor {
    constructor() {
        super('tranh18_interceptor');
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

const interceptor = new Tranh18Interceptor();

async function fetchDoc(url: string): Promise<cheerio.CheerioAPI> {
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
    try {
        const [pRes, pData] = await Application.scheduleRequest({
            url: `${PROXY_URL}/?url=${encodeURIComponent(url)}`,
            method: 'GET',
        });
        const pHtml = Application.arrayBufferToUTF8String(pData);
        if (pRes.status === 200 && pHtml && !pHtml.includes('challenges.cloudflare.com') && !pHtml.includes('cf-challenge')) {
            return cheerio.load(pHtml);
        }
    } catch {
        // Fallback to direct request
    }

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
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`Tranh18: HTTP ${res.status}`);
    }
    return cheerio.load(html);
}

function getGenreItems(): { id: string; title: string }[] {
    const tagSections = parser.getSearchTags() as any[];
    const items: { id: string; title: string }[] = [];
    for (const sec of tagSections) {
        for (const t of sec.tags ?? []) {
            if (t.id && t.label && !String(t.id).startsWith('artist:') && !String(t.id).startsWith('author:')) {
                items.push({ id: String(t.id), title: String(t.label) });
            }
        }
    }
    return items;
}

class Tranh18Extension {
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
            { id: 'manhwa', title: 'Manhwa 18+', type: DiscoverSectionType.simpleCarousel },
            { id: 'completed', title: 'Truyện Hoàn Thành', type: DiscoverSectionType.simpleCarousel },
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
        let url = `${baseUrl}/update?page=${page}`;
        if (section.id === 'manhwa') url = `${baseUrl}/tag/manhwa?page=${page}`;
        else if (section.id === 'completed') url = `${baseUrl}/completed?page=${page}`;

        const $ = await fetchDoc(url);
        const items = to09CarouselItems(parser.parseCards($, baseUrl, PROXY_URL) as any[], section.id === 'latest');
        const isLast = items.length === 0 || parser.isLastPage($, page);
        return isLast ? { items } : { items, metadata: page + 1 };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: 'update', label: 'Mới cập nhật' },
            { id: 'completed', label: 'Đã hoàn thành' },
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

        let url: string;
        if (query.title?.trim()) {
            url = `${baseUrl}/search?keyword=${encodeURIComponent(query.title.trim())}&page=${page}`;
        } else if (genres[0]) {
            if (genres[0].startsWith('artist:')) {
                url = `${baseUrl}/search?keyword=${encodeURIComponent(genres[0].replace(/^artist:/, ''))}&page=${page}`;
            } else if (genres[0].startsWith('author:')) {
                url = `${baseUrl}/author/${encodeURIComponent(genres[0].replace(/^author:/, ''))}?page=${page}`;
            } else {
                url = `${baseUrl}/comics?tag=${encodeURIComponent(genres[0])}&page=${page}`;
            }
        } else {
            const ep = sortingOption?.id === 'completed' ? 'completed' : 'update';
            url = `${baseUrl}/${ep}?page=${page}`;
        }

        const $ = await fetchDoc(url);
        const items = to09SearchItems(parser.parseCards($, baseUrl, PROXY_URL) as any[]);
        const isLast = items.length === 0 || parser.isLastPage($, page);
        return isLast ? { items } : { items, metadata: page + 1 };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/comic/${mangaId}`);
        return to09SourceManga(parser.parseMangaDetails($, mangaId, baseUrl, PROXY_URL), ContentRating.ADULT, `${baseUrl}/comic/${mangaId}`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/comic/${sourceManga.mangaId}`);
        return to09Chapters(parser.parseChapters($, sourceManga.mangaId) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const cleanId = chapter.chapterId.replace(/^\//, '');
        const $ = await fetchDoc(`${baseUrl}/${cleanId}`);
        const details = parser.parseChapterDetails($, chapter.sourceManga.mangaId, chapter.chapterId, baseUrl, PROXY_URL) as any;
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages: details.pages ?? [],
        };
    }
}

export const Tranh18 = expose09Extension(new Tranh18Extension());
