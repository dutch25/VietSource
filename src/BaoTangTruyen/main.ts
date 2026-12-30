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
import { BaoTangTruyenParser } from './BaoTangTruyenParser';
import { DEFAULT_BASE_URL } from './BaoTangTruyenSetting';

installLegacyAppShim();

const parser = new BaoTangTruyenParser();
let cachedUserAgent = '';
let cachedGenres: { id: string; title: string }[] = [];

class BaoTangTruyenInterceptor extends PaperbackInterceptor {
    constructor() {
        super('baotangtruyen_interceptor');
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

const interceptor = new BaoTangTruyenInterceptor();

async function fetchDoc(url: string): Promise<cheerio.CheerioAPI> {
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
    const [res, data] = await Application.scheduleRequest({
        url,
        method: 'GET',
        headers: { Referer: `${baseUrl}/`, 'User-Agent': cachedUserAgent },
    });
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`BaoTangTruyen: HTTP ${res.status}`);
    }
    return cheerio.load(Application.arrayBufferToUTF8String(data));
}

async function ensureGenres(): Promise<{ id: string; title: string }[]> {
    if (cachedGenres.length > 0) return cachedGenres;
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    const $ = await fetchDoc(`${baseUrl}/tim-truyen`);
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

class BaoTangTruyenExtension {
    async initialise(): Promise<void> {
        cachedUserAgent = await Application.getDefaultUserAgent();
        interceptor.registerInterceptor();
    }

    async getSettingsForm() {
        return new DomainSettingsForm(DEFAULT_BASE_URL);
    }

    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return [
            { id: 'featured', title: 'Truyện Đề Cử', type: DiscoverSectionType.featured },
            { id: 'latest', title: 'Mới Cập Nhật', type: DiscoverSectionType.simpleCarousel },
            { id: 'hot', title: 'Truyện Hot', type: DiscoverSectionType.simpleCarousel },
            { id: 'manhwa', title: 'Manhwa', type: DiscoverSectionType.simpleCarousel },
            { id: 'manhua', title: 'Manhua', type: DiscoverSectionType.simpleCarousel },
            { id: 'manga', title: 'Manga', type: DiscoverSectionType.simpleCarousel },
            { id: 'comic', title: 'Comic', type: DiscoverSectionType.simpleCarousel },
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

        let url = `${baseUrl}/?page=${page}`;
        if (section.id === 'featured') {
            url = `${baseUrl}/`;
        } else if (section.id === 'hot') {
            url = `${baseUrl}/truyen-hot?page=${page}`;
        } else if (['manhwa', 'manhua', 'manga', 'comic'].includes(section.id)) {
            url = `${baseUrl}/tim-truyen/${section.id}?page=${page}`;
        }

        const $ = await fetchDoc(url);
        if (section.id === 'featured') {
            return { items: to09CarouselItems(parser.parseFeatured($, baseUrl) as any[], true) };
        }
        const items = to09CarouselItems(parser.parseMangaList($, baseUrl) as any[], false);
        const isLast = items.length === 0 || parser.isLastPage($);
        return isLast ? { items } : { items, metadata: page + 1 };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: '', label: 'Mới cập nhật' },
            { id: 'hot', label: 'Truyện Hot' },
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
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const keyword = (query.title ?? '').trim();
        const genresArr = Array.isArray(query.metadata?.genres) ? query.metadata.genres : [];
        const tagId = genresArr[0] ? String(genresArr[0]) : '';

        let url: string;
        if (keyword) {
            url = `${baseUrl}/tim-truyen?keyword=${encodeURIComponent(keyword)}&page=${page}`;
        } else if (tagId) {
            url = `${baseUrl}/tim-truyen/${tagId}?page=${page}`;
        } else if (sortingOption?.id === 'hot') {
            url = `${baseUrl}/truyen-hot?page=${page}`;
        } else {
            url = `${baseUrl}/tim-truyen?page=${page}`;
        }

        const $ = await fetchDoc(url);
        const items = to09SearchItems(parser.parseMangaList($, baseUrl) as any[]);
        const isLast = items.length === 0 || parser.isLastPage($);
        return isLast ? { items } : { items, metadata: page + 1 };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/truyen-tranh/${mangaId}`);
        return to09SourceManga(parser.parseMangaDetails($, mangaId, baseUrl), ContentRating.MATURE, `${baseUrl}/truyen-tranh/${mangaId}`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/truyen-tranh/${sourceManga.mangaId}`);
        return to09Chapters(parser.parseChapters($, sourceManga.mangaId) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/truyen-tranh/${chapter.sourceManga.mangaId}/${chapter.chapterId}`);
        const pages = parser.parseChapterDetails($, baseUrl);
        if (pages.length === 0) {
            throw new Error(`No pages found for ${chapter.sourceManga.mangaId}/${chapter.chapterId}`);
        }
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages,
        };
    }
}

export const BaoTangTruyen = expose09Extension(new BaoTangTruyenExtension());
