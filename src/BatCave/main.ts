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
import { BatCaveParser } from './BatCaveParser';
import { DEFAULT_BASE_URL } from './BatCaveSetting';

installLegacyAppShim();

const parser = new BatCaveParser();
const cookieStorageInterceptor = new CookieStorageInterceptor({ storage: 'stateManager' });
let cachedUserAgent = '';
let cachedGenres: { id: string; title: string }[] = [];

class BatCaveInterceptor extends PaperbackInterceptor {
    constructor() {
        super('batcave_interceptor');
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

const interceptor = new BatCaveInterceptor();

function checkCloudflare(status: number, data: string, baseUrl: string): void {
    if (
        status === 403 ||
        status === 503 ||
        data.includes('Just a moment...') ||
        data.includes('__guard_trust') ||
        data.includes('/_c/') ||
        data.includes('cf-challenge') ||
        data.includes('Enable JavaScript and cookies')
    ) {
        throw new CloudflareError({
            url: `${baseUrl}/`,
            method: 'GET',
            headers: { Referer: `${baseUrl}/`, 'User-Agent': cachedUserAgent },
        });
    }
}

async function fetchRaw(url: string, opts?: { method?: 'GET' | 'POST'; headers?: Record<string, string>; body?: string }): Promise<string> {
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
    const text = Application.arrayBufferToUTF8String(data);
    checkCloudflare(res.status, text, baseUrl);
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`BatCave: HTTP ${res.status}`);
    }
    return text;
}

async function ensureGenres(): Promise<{ id: string; title: string }[]> {
    if (cachedGenres.length > 0) return cachedGenres;
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    const $ = cheerio.load(await fetchRaw(`${baseUrl}/comix/`));
    const tagSections = parser.parseSearchTags($) as any[];
    const items: { id: string; title: string }[] = [];
    for (const sec of tagSections) {
        for (const t of sec.tags ?? []) {
            if (t.id && t.label) items.push({ id: String(t.id), title: String(t.label) });
        }
    }
    cachedGenres = items;
    return items;
}

class BatCaveExtension {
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
            { id: 'popular', title: 'Popular Comics', type: DiscoverSectionType.featured },
            { id: 'views', title: 'Most Viewed', type: DiscoverSectionType.simpleCarousel },
            { id: 'latest', title: 'Latest Releases', type: DiscoverSectionType.simpleCarousel },
            { id: 'genres', title: 'Genres & Publishers', type: DiscoverSectionType.genres },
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
        const pageSegment = page > 1 ? `page/${page}/` : '';

        if (section.id === 'latest') {
            const $ = cheerio.load(await fetchRaw(`${baseUrl}/${pageSegment}`));
            const { items, hasNextPage } = parser.parseLatestMangas($, baseUrl);
            const mapped = to09CarouselItems(items as any[], false);
            return hasNextPage ? { items: mapped, metadata: page + 1 } : { items: mapped };
        }

        const sortBy = section.id === 'views' ? 'news_read' : 'rating';
        const $ = cheerio.load(await fetchRaw(`${baseUrl}/comix/${pageSegment}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `dlenewssortby=${sortBy}&dledirection=desc&set_new_sort=dle_sort_cat_1&set_direction_sort=dle_direction_cat_1`,
        }));
        const { items, hasNextPage } = parser.parseSearchMangas($, baseUrl);
        const mapped = to09CarouselItems(items as any[], section.id === 'popular');
        return hasNextPage ? { items: mapped, metadata: page + 1 } : { items: mapped };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: 'rating', label: 'Top Rated' },
            { id: 'news_read', label: 'Most Viewed' },
            { id: 'date', label: 'Latest' },
        ];
    }

    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        const genres = await ensureGenres();
        return new AdvancedFilterForm(
            [{ id: 'genres', title: 'Genres / Publishers', items: genres, maxItemCount: 5 }],
            query.metadata as Record<string, unknown> | undefined,
        );
    }

    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata?: unknown, sortingOption?: { id: string }): Promise<PagedResults<SearchResultItem>> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const pageSegment = page > 1 ? `page/${page}/` : '';
        const searchText = (query.title ?? '').trim();

        if (searchText) {
            const $ = cheerio.load(await fetchRaw(`${baseUrl}/search/${encodeURIComponent(searchText)}/${pageSegment}`));
            const { items, hasNextPage } = parser.parseSearchMangas($, baseUrl);
            const mapped = to09SearchItems(items as any[]);
            return hasNextPage ? { items: mapped, metadata: page + 1 } : { items: mapped };
        }

        const tags = Array.isArray(query.metadata?.genres) ? query.metadata.genres.map(String) : [];
        const publisherIds = tags.filter(t => t.startsWith('p:')).map(t => t.slice(2));
        const genreIds = tags.filter(t => t.startsWith('g:')).map(t => t.slice(2));
        const filterParts: string[] = [];
        if (publisherIds.length > 0) filterParts.push(`p=${publisherIds.join(',')}`);
        if (genreIds.length > 0) filterParts.push(`g=${genreIds.join(',')}`);
        if (filterParts.length === 0) filterParts.push('y[from]=1926', `y[to]=${new Date().getFullYear()}`);

        const sortBy = sortingOption?.id || 'rating';
        const $ = cheerio.load(await fetchRaw(`${baseUrl}/ComicList/${filterParts.join('/')}/${pageSegment}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `dlenewssortby=${sortBy}&dledirection=desc&set_new_sort=dle_sort_xfilter&set_direction_sort=dle_direction_xfilter`,
        }));
        const { items, hasNextPage } = parser.parseSearchMangas($, baseUrl);
        const mapped = to09SearchItems(items as any[]);
        return hasNextPage ? { items: mapped, metadata: page + 1 } : { items: mapped };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const cleanId = mangaId.replace(/^\/+/, '');
        const $ = cheerio.load(await fetchRaw(`${baseUrl}/${cleanId}`));
        if ($('header.page__header').length === 0 && $('h1').length === 0) {
            throw new CloudflareError({
                url: `${baseUrl}/`,
                method: 'GET',
                headers: { Referer: `${baseUrl}/`, 'User-Agent': cachedUserAgent },
            });
        }
        return to09SourceManga(parser.parseMangaDetails($, cleanId, baseUrl), ContentRating.EVERYONE, `${baseUrl}/${cleanId}`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const cleanId = sourceManga.mangaId.replace(/^\/+/, '');
        const $ = cheerio.load(await fetchRaw(`${baseUrl}/${cleanId}`));
        return to09Chapters(parser.parseChapters($) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const [newsId, rawChapId] = chapter.chapterId.split('/');
        const chapNumMatch = (rawChapId ?? '').match(/^\d+/);
        const numericChapId = chapNumMatch ? chapNumMatch[0] : (rawChapId ?? chapter.chapterId);

        const rawBody = await fetchRaw(`${baseUrl}/engine/ajax/controller.php?mod=api&action=reader/getChapterData`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
                Origin: baseUrl,
                Referer: `${baseUrl}/reader/${newsId}/${numericChapId}`,
            },
            body: JSON.stringify({ news_id: newsId, chapter_id: numericChapId }),
        });

        const parsed = JSON.parse(rawBody) as { data?: { images?: string[] } };
        const pages = (parsed.data?.images ?? []).map(img => {
            const trimmed = img.trim();
            return trimmed.startsWith('http') ? trimmed : `${baseUrl}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
        });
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

export const BatCave = expose09Extension(new BatCaveExtension());
