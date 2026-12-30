import {
    ContentRating,
    DiscoverSectionType,
    PaperbackInterceptor,
    type Chapter,
    type ChapterDetails,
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
import { HentaiFoxTopParser } from './HentaiFoxTopParser';
import { DEFAULT_BASE_URL } from './HentaiFoxTopSetting';

installLegacyAppShim();

const parser = new HentaiFoxTopParser();
let cachedUserAgent = '';
let cachedGenres: { id: string; title: string }[] = [];

class HentaiFoxTopInterceptor extends PaperbackInterceptor {
    constructor() {
        super('hentaifoxtop_interceptor');
    }

    override async interceptRequest(request: Request): Promise<Request> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
        request.headers = {
            Referer: `${baseUrl}/`,
            'User-Agent': cachedUserAgent,
            ...(request.headers ?? {}),
        };
        return request;
    }

    override async interceptResponse(_request: Request, _response: Response, data: ArrayBuffer): Promise<ArrayBuffer> {
        return data;
    }
}

const interceptor = new HentaiFoxTopInterceptor();

async function fetchDoc(url: string): Promise<cheerio.CheerioAPI> {
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
    const [res, data] = await Application.scheduleRequest({
        url,
        method: 'GET',
        headers: { Referer: `${baseUrl}/`, 'User-Agent': cachedUserAgent },
    });
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`HentaiFoxTop: HTTP ${res.status}`);
    }
    return cheerio.load(Application.arrayBufferToUTF8String(data));
}

async function ensureGenres(): Promise<{ id: string; title: string }[]> {
    if (cachedGenres.length > 0) return cachedGenres;
    try {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/tags`);
        const tagSections = parser.parseSearchTags($) as any[];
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

class HentaiFoxTopExtension {
    async initialise(): Promise<void> {
        cachedUserAgent = await Application.getDefaultUserAgent();
        interceptor.registerInterceptor();
    }

    async getSettingsForm() {
        return new DomainSettingsForm(DEFAULT_BASE_URL);
    }

    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return [
            { id: 'latest', title: 'Latest', type: DiscoverSectionType.featured },
            { id: 'popular', title: 'Popular', type: DiscoverSectionType.simpleCarousel },
            { id: 'private1', title: 'Private Section 1', type: DiscoverSectionType.simpleCarousel },
            { id: 'private2', title: 'Private Section 2', type: DiscoverSectionType.simpleCarousel },
            { id: 'genres', title: 'Tags', type: DiscoverSectionType.genres },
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
        let url = `${baseUrl}/?page=${page}`;
        if (section.id === 'popular') url = `${baseUrl}/?sort=popular&page=${page}`;
        else if (section.id === 'private1') url = `${baseUrl}/tag/anal?sort=popular&page=${page}`;
        else if (section.id === 'private2') url = `${baseUrl}/tag/anal?page=${page}`;

        const $ = await fetchDoc(url);
        const { items, hasNextPage } = parser.parseGalleryList($, baseUrl);
        const mapped = to09CarouselItems(items as any[], section.id === 'latest');
        return hasNextPage && mapped.length > 0 ? { items: mapped, metadata: page + 1 } : { items: mapped };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: 'latest', label: 'Latest' },
            { id: 'popular', label: 'Popular' },
        ];
    }

    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        const genres = await ensureGenres();
        return new AdvancedFilterForm(
            [{ id: 'genres', title: 'Tags', items: genres, maxItemCount: 1 }],
            query.metadata as Record<string, unknown> | undefined,
        );
    }

    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata?: unknown, sortingOption?: { id: string }): Promise<PagedResults<SearchResultItem>> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const keyword = (query.title ?? '').trim();
        const genres = Array.isArray(query.metadata?.genres) ? query.metadata.genres.map(String) : [];
        const sort = sortingOption?.id === 'popular' ? '&sort=popular' : '';

        let url: string;
        if (keyword) {
            url = `${baseUrl}/search?key=${encodeURIComponent(keyword)}&page=${page}${sort}`;
        } else if (genres[0]) {
            const parts = genres[0].split(':');
            const type = parts.length > 1 ? parts[0] : 'tag';
            const slug = parts.length > 1 ? parts[1] : genres[0];
            url = `${baseUrl}/${type}/${encodeURIComponent(slug)}?page=${page}${sort}`;
        } else {
            url = `${baseUrl}/?page=${page}${sort}`;
        }

        const $ = await fetchDoc(url);
        const { items, hasNextPage } = parser.parseGalleryList($, baseUrl);
        const mapped = to09SearchItems(items as any[]);
        return hasNextPage && mapped.length > 0 ? { items: mapped, metadata: page + 1 } : { items: mapped };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/g/${mangaId}`);
        return to09SourceManga(parser.parseMangaDetails($, mangaId, baseUrl), ContentRating.ADULT, `${baseUrl}/g/${mangaId}`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/g/${sourceManga.mangaId}`);
        return to09Chapters(parser.parseChapters($, sourceManga.mangaId) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/g/${chapter.sourceManga.mangaId}`);
        const pages = parser.parseChapterPages($, chapter.sourceManga.mangaId, baseUrl);
        if (pages.length === 0) throw new Error(`No pages found for gallery ${chapter.sourceManga.mangaId}`);
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages,
        };
    }
}

export const HentaiFoxTop = expose09Extension(new HentaiFoxTopExtension());
