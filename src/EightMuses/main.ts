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
import { EightMusesParser } from './EightMusesParser';
import { DEFAULT_BASE_URL } from './EightMusesSetting';

installLegacyAppShim();

const parser = new EightMusesParser();
let cachedUserAgent = '';

class EightMusesInterceptor extends PaperbackInterceptor {
    constructor() {
        super('eightmuses_interceptor');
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

const interceptor = new EightMusesInterceptor();

async function fetchRaw(url: string): Promise<{ $: cheerio.CheerioAPI; raw: string }> {
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
    const [res, data] = await Application.scheduleRequest({
        url,
        method: 'GET',
        headers: { Referer: `${baseUrl}/`, 'User-Agent': cachedUserAgent },
    });
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`EightMuses: HTTP ${res.status}`);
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

class EightMusesExtension {
    async initialise(): Promise<void> {
        cachedUserAgent = await Application.getDefaultUserAgent();
        interceptor.registerInterceptor();
    }

    async getSettingsForm() {
        return new DomainSettingsForm(DEFAULT_BASE_URL);
    }

    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return [
            { id: 'popular', title: 'Xem Nhiều (Popular)', type: DiscoverSectionType.featured },
            { id: 'new', title: 'Mới Nhất (New Uploads)', type: DiscoverSectionType.simpleCarousel },
            { id: 'uncensored', title: 'Uncensored Manga', type: DiscoverSectionType.simpleCarousel },
            { id: 'hentai_en', title: 'Hentai & Manga English', type: DiscoverSectionType.simpleCarousel },
            { id: 'fakku', title: 'Fakku Comics', type: DiscoverSectionType.simpleCarousel },
            { id: 'anal', title: 'Top Anal', type: DiscoverSectionType.simpleCarousel },
            { id: 'genres', title: 'Tags', type: DiscoverSectionType.genres },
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
        if (section.id === 'popular') url = page === 1 ? `${baseUrl}/popular` : `${baseUrl}/popular/page/${page}`;
        else if (section.id === 'new') url = page === 1 ? `${baseUrl}/new` : `${baseUrl}/new/page/${page}`;
        else if (section.id === 'uncensored') url = page === 1 ? `${baseUrl}/tag/uncensored` : `${baseUrl}/tag/uncensored/page/${page}`;
        else if (section.id === 'hentai_en') url = page === 1 ? `${baseUrl}/collection/hentai-and-manga-english-42635` : `${baseUrl}/collection/hentai-and-manga-english-42635/page/${page}`;
        else if (section.id === 'fakku') url = page === 1 ? `${baseUrl}/collection/fakku-comics-32996` : `${baseUrl}/collection/fakku-comics-32996/page/${page}`;
        else if (section.id === 'anal') url = page === 1 ? `${baseUrl}/search?tag=anal&sort=popular` : `${baseUrl}/search/page/${page}?tag=anal&sort=popular`;
        if (!url) return { items: [] };

        const { $ } = await fetchRaw(url);
        const items = to09CarouselItems(parser.parseCards($, baseUrl) as any[], section.id === 'popular');
        const isLast = items.length === 0 || parser.isLastPage($);
        return isLast ? { items } : { items, metadata: page + 1 };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: 'popular', label: 'Popular' },
            { id: 'new', label: 'New Uploads' },
        ];
    }

    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        return new AdvancedFilterForm(
            [{ id: 'genres', title: 'Tags / Collections', items: getGenreItems(), maxItemCount: 1 }],
            query.metadata as Record<string, unknown> | undefined,
        );
    }

    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata?: unknown, sortingOption?: { id: string }): Promise<PagedResults<SearchResultItem>> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const genres = Array.isArray(query.metadata?.genres) ? query.metadata.genres.map(String) : [];

        let url: string;
        if (query.title?.trim()) {
            const cleanTitle = encodeURIComponent(query.title.trim());
            url = page === 1 ? `${baseUrl}/search?q=${cleanTitle}` : `${baseUrl}/search/page/${page}?q=${cleanTitle}`;
        } else if (genres[0]) {
            url = genres[0].startsWith('collection/')
                ? (page === 1 ? `${baseUrl}/${genres[0]}` : `${baseUrl}/${genres[0]}/page/${page}`)
                : (page === 1 ? `${baseUrl}/tag/${genres[0]}` : `${baseUrl}/tag/${genres[0]}/page/${page}`);
        } else {
            const sort = sortingOption?.id === 'new' ? 'new' : 'popular';
            url = page === 1 ? `${baseUrl}/${sort}` : `${baseUrl}/${sort}/page/${page}`;
        }

        const { $ } = await fetchRaw(url);
        const items = to09SearchItems(parser.parseCards($, baseUrl) as any[]);
        const isLast = items.length === 0 || parser.isLastPage($);
        return isLast ? { items } : { items, metadata: page + 1 };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const { $ } = await fetchRaw(`${baseUrl}/g/${mangaId}`);
        return to09SourceManga(parser.parseMangaDetails($, mangaId, baseUrl), ContentRating.ADULT, `${baseUrl}/g/${mangaId}`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const { $ } = await fetchRaw(`${baseUrl}/g/${sourceManga.mangaId}`);
        return to09Chapters(parser.parseChapters($, sourceManga.mangaId) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const { raw } = await fetchRaw(`${baseUrl}/g/${chapter.sourceManga.mangaId}`);
        const details = parser.parseChapterDetails(chapter.sourceManga.mangaId, chapter.chapterId, raw, baseUrl) as any;
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages: details.pages ?? [],
        };
    }
}

export const EightMuses = expose09Extension(new EightMusesExtension());
