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
import { ILikeComixParser } from './ILikeComixParser';
import { DEFAULT_BASE_URL } from './ILikeComixSetting';

installLegacyAppShim();

const parser = new ILikeComixParser();
let cachedUserAgent = '';

class ILikeComixInterceptor extends PaperbackInterceptor {
    constructor() {
        super('ilikecomix_interceptor');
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

const interceptor = new ILikeComixInterceptor();

async function fetchDoc(url: string): Promise<cheerio.CheerioAPI> {
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
    const [res, data] = await Application.scheduleRequest({
        url,
        method: 'GET',
        headers: { Referer: `${baseUrl}/`, 'User-Agent': cachedUserAgent },
    });
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`ILikeComix: HTTP ${res.status}`);
    }
    return cheerio.load(Application.arrayBufferToUTF8String(data));
}

function getComicUrl(mangaId: string, baseUrl: string): string {
    return mangaId.includes('/')
        ? `https://ilikecomix.com/${mangaId.replace(/^\//, '')}/`
        : `${baseUrl}/c/${mangaId}/`;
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

class ILikeComixExtension {
    async initialise(): Promise<void> {
        cachedUserAgent = await Application.getDefaultUserAgent();
        interceptor.registerInterceptor();
    }

    async getSettingsForm() {
        return new DomainSettingsForm(DEFAULT_BASE_URL);
    }

    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return [
            { id: 'latest', title: 'Mới Cập Nhật', type: DiscoverSectionType.featured },
            { id: '3d', title: '3D Comics', type: DiscoverSectionType.simpleCarousel },
            { id: 'hentai', title: 'Hentai Comics', type: DiscoverSectionType.simpleCarousel },
            { id: 'interracial', title: 'Interracial', type: DiscoverSectionType.simpleCarousel },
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
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        let url = '';
        if (section.id === 'latest') url = page === 1 ? `${baseUrl}/` : `${baseUrl}/page/${page}/`;
        else if (section.id === '3d') url = page === 1 ? 'https://ilikecomix.com/c-book/3d-cgi-comics/' : `https://ilikecomix.com/c-book/3d-cgi-comics/page/${page}/`;
        else if (section.id === 'hentai') url = page === 1 ? 'https://ilikecomix.com/c-book/simply-nhentai/' : `https://ilikecomix.com/c-book/simply-nhentai/page/${page}/`;
        else if (section.id === 'interracial') url = page === 1 ? 'https://ilikecomix.com/c-book/fakku-interracial/' : `https://ilikecomix.com/c-book/fakku-interracial/page/${page}/`;
        if (!url) return { items: [] };

        const $ = await fetchDoc(url);
        const items = to09CarouselItems(parser.parseCards($, baseUrl) as any[], section.id === 'latest');
        const isLast = items.length === 0 || parser.isLastPage($);
        return isLast ? { items } : { items, metadata: page + 1 };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: 'latest', label: 'Latest' },
            { id: '3d-cgi-comics', label: '3D Comics' },
            { id: 'simply-nhentai', label: 'Hentai Comics' },
        ];
    }

    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        return new AdvancedFilterForm(
            [{ id: 'genres', title: 'Categories', items: getGenreItems(), maxItemCount: 1 }],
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
            url = page === 1 ? `${baseUrl}/?s=${cleanTitle}&post_type=wp-manga` : `${baseUrl}/page/${page}/?s=${cleanTitle}&post_type=wp-manga`;
        } else if (genres[0]) {
            url = page === 1 ? `https://ilikecomix.com/c-book/${genres[0]}/` : `https://ilikecomix.com/c-book/${genres[0]}/page/${page}/`;
        } else if (sortingOption?.id && sortingOption.id !== 'latest') {
            url = page === 1 ? `https://ilikecomix.com/c-book/${sortingOption.id}/` : `https://ilikecomix.com/c-book/${sortingOption.id}/page/${page}/`;
        } else {
            url = page === 1 ? `${baseUrl}/` : `${baseUrl}/page/${page}/`;
        }

        const $ = await fetchDoc(url);
        const items = to09SearchItems(parser.parseCards($, baseUrl) as any[]);
        const isLast = items.length === 0 || parser.isLastPage($);
        return isLast ? { items } : { items, metadata: page + 1 };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const url = getComicUrl(mangaId, baseUrl);
        const $ = await fetchDoc(url);
        return to09SourceManga(parser.parseMangaDetails($, mangaId, baseUrl), ContentRating.ADULT, url);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(getComicUrl(sourceManga.mangaId, baseUrl));
        return to09Chapters(parser.parseChapters($, sourceManga.mangaId) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const mangaId = chapter.sourceManga.mangaId;
        const chapterId = chapter.chapterId;
        let url: string;
        if (chapterId.includes('/')) {
            url = `https://ilikecomix.com/${chapterId.replace(/^\//, '')}/`;
        } else if (chapterId.startsWith('issue-') || chapterId.startsWith('part-') || chapterId.startsWith('chapter-')) {
            url = `${baseUrl}/c/${mangaId}/${chapterId}/`;
        } else {
            url = getComicUrl(mangaId, baseUrl);
        }
        const $ = await fetchDoc(url);
        const details = parser.parseChapterDetails($, mangaId, chapterId, baseUrl) as any;
        return {
            id: chapterId,
            mangaId,
            pages: details.pages ?? [],
        };
    }
}

export const ILikeComix = expose09Extension(new ILikeComixExtension());
