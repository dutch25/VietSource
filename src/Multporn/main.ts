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
import { MultpornParser } from './MultpornParser';
import { DEFAULT_BASE_URL } from './MultpornSetting';

installLegacyAppShim();

const parser = new MultpornParser();
let cachedUserAgent = '';

class MultpornInterceptor extends PaperbackInterceptor {
    constructor() {
        super('multporn_interceptor');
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

const interceptor = new MultpornInterceptor();

async function fetchRaw(url: string): Promise<{ $: cheerio.CheerioAPI; raw: string }> {
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
    const [res, data] = await Application.scheduleRequest({
        url,
        method: 'GET',
        headers: { Referer: `${baseUrl}/`, 'User-Agent': cachedUserAgent },
    });
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`Multporn: HTTP ${res.status}`);
    }
    const raw = Application.arrayBufferToUTF8String(data);
    return { $: cheerio.load(raw), raw };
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

class MultpornExtension {
    async initialise(): Promise<void> {
        cachedUserAgent = await Application.getDefaultUserAgent();
        interceptor.registerInterceptor();
    }

    async getSettingsForm() {
        return new DomainSettingsForm(DEFAULT_BASE_URL);
    }

    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return [
            { id: 'new_comics', title: 'Comics Mới Nhất', type: DiscoverSectionType.featured },
            { id: 'hentai_manga', title: 'Hentai Manga Mới Nhất', type: DiscoverSectionType.simpleCarousel },
            { id: 'updated_comics', title: 'Comics Cập Nhật', type: DiscoverSectionType.simpleCarousel },
            { id: 'updated_manga', title: 'Manga Cập Nhật', type: DiscoverSectionType.simpleCarousel },
            { id: 'genres', title: 'Categories', type: DiscoverSectionType.genres },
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
        const page = typeof metadata === 'number' && metadata >= 0 ? Math.floor(metadata) : 0;
        let url = '';
        if (section.id === 'new_comics') url = page === 0 ? `${baseUrl}/new?type=1` : `${baseUrl}/new?type=1&page=${page}`;
        else if (section.id === 'hentai_manga') url = page === 0 ? `${baseUrl}/new?type=3&language=1` : `${baseUrl}/new?type=3&language=1&page=${page}`;
        else if (section.id === 'updated_comics') url = page === 0 ? `${baseUrl}/updated_comics` : `${baseUrl}/updated_comics?page=${page}`;
        else if (section.id === 'updated_manga') url = page === 0 ? `${baseUrl}/updated_manga` : `${baseUrl}/updated_manga?page=${page}`;
        if (!url) return { items: [] };

        const { $ } = await fetchRaw(url);
        const items = to09CarouselItems(parser.parseCards($, baseUrl) as any[], section.id === 'new_comics');
        const isLast = items.length === 0 || parser.isLastPage($);
        return isLast ? { items } : { items, metadata: page + 1 };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: 'new?type=1', label: 'New Comics' },
            { id: 'updated_comics', label: 'Updated Comics' },
            { id: 'new?type=3&language=1', label: 'New Hentai Manga' },
            { id: 'updated_manga', label: 'Updated Manga' },
        ];
    }

    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        return new AdvancedFilterForm(
            [{ id: 'genres', title: 'Category', items: getGenreItems(), maxItemCount: 1 }],
            query.metadata as Record<string, unknown> | undefined,
        );
    }

    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata?: unknown, sortingOption?: { id: string }): Promise<PagedResults<SearchResultItem>> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const page = typeof metadata === 'number' && metadata >= 0 ? Math.floor(metadata) : 0;
        const genres = Array.isArray(query.metadata?.genres) ? query.metadata.genres.map(String) : [];

        let url: string;
        if (query.title?.trim()) {
            const keyword = encodeURIComponent(query.title.trim());
            url = page === 0 ? `${baseUrl}/search?search_api_views_fulltext=${keyword}` : `${baseUrl}/search?search_api_views_fulltext=${keyword}&page=${page}`;
        } else if (genres[0]) {
            const cat = genres[0];
            url = page === 0 ? `${baseUrl}/${cat}` : `${baseUrl}/${cat}${cat.includes('?') ? '&' : '?'}page=${page}`;
        } else {
            const basePath = sortingOption?.id || 'new?type=1';
            url = page === 0 ? `${baseUrl}/${basePath}` : `${baseUrl}/${basePath}${basePath.includes('?') ? '&' : '?'}page=${page}`;
        }

        const { $ } = await fetchRaw(url);
        const items = to09SearchItems(parser.parseCards($, baseUrl) as any[]);
        const isLast = items.length === 0 || parser.isLastPage($);
        return isLast ? { items } : { items, metadata: page + 1 };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const cleanId = mangaId.replace(/^\//, '');
        const { $ } = await fetchRaw(`${baseUrl}/${cleanId}`);
        return to09SourceManga(parser.parseMangaDetails($, mangaId, baseUrl), ContentRating.ADULT, `${baseUrl}/${cleanId}`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const cleanId = sourceManga.mangaId.replace(/^\//, '');
        const { $, raw } = await fetchRaw(`${baseUrl}/${cleanId}`);
        return to09Chapters(parser.parseChapters($, sourceManga.mangaId, raw) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const cleanId = chapter.chapterId.replace(/^\//, '');
        const { $, raw } = await fetchRaw(`${baseUrl}/${cleanId}`);

        let pages: string[] = [];
        const match = raw.match(/"configUrl":\s*"([^"]+)"/);
        if (match) {
            try {
                const configUrl = match[1].replace(/\\/g, '');
                const xmlUrl = configUrl.startsWith('http') ? configUrl : `${baseUrl}${configUrl}`;
                const xmlRes = await fetchRaw(xmlUrl);
                pages = parser.parseJuiceboxXml(xmlRes.raw);
            } catch {
                // fallback
            }
        }
        if (pages.length === 0) pages = parser.parseFallbackPages($);
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages,
        };
    }
}

export const Multporn = expose09Extension(new MultpornExtension());
