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
import { AllPornComicParser } from './AllPornComicParser';
import { DEFAULT_BASE_URL } from './AllPornComicSetting';

installLegacyAppShim();

const parser = new AllPornComicParser();
const cookieStorageInterceptor = new CookieStorageInterceptor({ storage: 'stateManager' });
let cachedUserAgent = '';

class AllPornComicInterceptor extends PaperbackInterceptor {
    constructor() {
        super('allporncomic_interceptor');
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

const interceptor = new AllPornComicInterceptor();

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
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`AllPornComic: HTTP ${res.status}`);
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

class AllPornComicExtension {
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
            { id: 'trending', title: 'Xem Nhiều (Trending)', type: DiscoverSectionType.simpleCarousel },
            { id: 'rating', title: 'Đánh Giá Cao', type: DiscoverSectionType.simpleCarousel },
            { id: 'private_1', title: 'Private 1', type: DiscoverSectionType.simpleCarousel },
            { id: 'private_2', title: 'Private 2', type: DiscoverSectionType.simpleCarousel },
            { id: 'private_3', title: 'Private 3', type: DiscoverSectionType.simpleCarousel },
            { id: '3d', title: '3D Comics', type: DiscoverSectionType.simpleCarousel },
            { id: 'manhwa', title: 'Manhwa 18+', type: DiscoverSectionType.simpleCarousel },
            { id: 'hentai', title: 'Hentai Manga', type: DiscoverSectionType.simpleCarousel },
            { id: 'genres', title: 'Genres', type: DiscoverSectionType.genres },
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
        let url = '';
        if (section.id === 'latest') url = page === 1 ? `${baseUrl}/porncomic/?m_orderby=latest` : `${baseUrl}/porncomic/page/${page}/?m_orderby=latest`;
        else if (section.id === 'trending') url = page === 1 ? `${baseUrl}/porncomic/?m_orderby=views` : `${baseUrl}/porncomic/page/${page}/?m_orderby=views`;
        else if (section.id === 'rating') url = page === 1 ? `${baseUrl}/porncomic/?m_orderby=rating` : `${baseUrl}/porncomic/page/${page}/?m_orderby=rating`;
        else if (section.id === 'private_1' || section.id === 'private_2' || section.id === 'private_3') {
            const order = section.id === 'private_1' ? 'rating' : section.id === 'private_2' ? 'trending' : 'views';
            url = page === 1
                ? `${baseUrl}/?s&post_type=wp-manga&genre%5B0%5D=analc&genre%5B1%5D=uncensorede&op&author&artist&release&adult&m_orderby=${order}`
                : `${baseUrl}/page/${page}/?s&post_type=wp-manga&genre%5B0%5D=analc&genre%5B1%5D=uncensorede&op&author&artist&release&adult&m_orderby=${order}`;
        } else if (section.id === '3d') url = page === 1 ? `${baseUrl}/porncomic-category/3dd/` : `${baseUrl}/porncomic-category/3dd/page/${page}/`;
        else if (section.id === 'manhwa') url = page === 1 ? `${baseUrl}/porncomic-category/manhwad/` : `${baseUrl}/porncomic-category/manhwad/page/${page}/`;
        else if (section.id === 'hentai') url = page === 1 ? `${baseUrl}/porncomic-category/hentaib/` : `${baseUrl}/porncomic-category/hentaib/page/${page}/`;

        if (!url) return { items: [] };
        const $ = await fetchDoc(url);
        const items = to09CarouselItems(parser.parseCards($, baseUrl) as any[], section.id === 'latest');
        const isLast = items.length === 0 || parser.isLastPage($);
        return isLast ? { items } : { items, metadata: page + 1 };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: 'latest', label: 'Latest' },
            { id: 'views', label: 'Most Viewed' },
            { id: 'trending', label: 'Trending' },
            { id: 'rating', label: 'Top Rated' },
        ];
    }

    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        return new AdvancedFilterForm(
            [{ id: 'genres', title: 'Genres', items: getGenreItems(), maxItemCount: 1 }],
            query.metadata as Record<string, unknown> | undefined,
        );
    }

    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata?: unknown, sortingOption?: { id: string }): Promise<PagedResults<SearchResultItem>> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const genres = Array.isArray(query.metadata?.genres) ? query.metadata.genres.map(String) : [];
        const sort = sortingOption?.id ? `m_orderby=${encodeURIComponent(sortingOption.id)}` : 'm_orderby=latest';

        let url: string;
        if (query.title?.trim()) {
            const cleanTitle = encodeURIComponent(query.title.trim());
            url = page === 1 ? `${baseUrl}/?s=${cleanTitle}&post_type=wp-manga&${sort}` : `${baseUrl}/page/${page}/?s=${cleanTitle}&post_type=wp-manga&${sort}`;
        } else if (genres[0]) {
            url = page === 1 ? `${baseUrl}/porncomic-category/${genres[0]}/?${sort}` : `${baseUrl}/porncomic-category/${genres[0]}/page/${page}/?${sort}`;
        } else {
            url = page === 1 ? `${baseUrl}/porncomic/?${sort}` : `${baseUrl}/porncomic/page/${page}/?${sort}`;
        }

        const $ = await fetchDoc(url);
        const items = to09SearchItems(parser.parseCards($, baseUrl) as any[]);
        const isLast = items.length === 0 || parser.isLastPage($);
        return isLast ? { items } : { items, metadata: page + 1 };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/porncomic/${mangaId}/`);
        return to09SourceManga(parser.parseMangaDetails($, mangaId, baseUrl), ContentRating.ADULT, `${baseUrl}/porncomic/${mangaId}/`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/porncomic/${sourceManga.mangaId}/`);
        return to09Chapters(parser.parseChapters($, sourceManga.mangaId) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/porncomic/${chapter.sourceManga.mangaId}/${chapter.chapterId}/`);
        const details = parser.parseChapterDetails($, chapter.sourceManga.mangaId, chapter.chapterId, baseUrl) as any;
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages: details.pages ?? [],
        };
    }
}

export const AllPornComic = expose09Extension(new AllPornComicExtension());
