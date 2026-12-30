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
    detectRedirectOrigin,
    DomainSettingsForm,
    expose09Extension,
    getStoredBaseUrl,
    installLegacyAppShim,
    probeNextNumberedDomain,
    to09CarouselItems,
    to09Chapters,
    to09SearchItems,
    to09SourceManga,
} from '../native09Common';
import { Parser } from './TopTruyenParser';
import { DEFAULT_BASE_URL } from './TopTruyenSetting';

installLegacyAppShim();

const parser = new Parser();
let cachedUserAgent = '';

function isLastPage($: cheerio.CheerioAPI): boolean {
    let current = $('ul.pagination li.page-item.active span').text();
    if (!current) current = $('ul.pagination li.page-item.active a').text();
    const lastPage = $('ul.pagination li.page-item:nth-last-child(2) a').text();
    if (current) {
        if (!lastPage) return $('ul.pagination a[rel="next"]').length === 0;
        return (+lastPage) === (+current);
    }
    return true;
}

class TopTruyenInterceptor extends PaperbackInterceptor {
    constructor() {
        super('toptruyen_interceptor');
    }

    override async interceptRequest(request: Request): Promise<Request> {
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL) + '/';
        if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
        request.headers = {
            Referer: domain,
            'User-Agent': cachedUserAgent,
            ...(request.headers ?? {}),
        };
        return request;
    }

    override async interceptResponse(_request: Request, _response: Response, data: ArrayBuffer): Promise<ArrayBuffer> {
        return data;
    }
}

const interceptor = new TopTruyenInterceptor();
let cachedGenres: { id: string; title: string }[] = [];

async function fetchDoc(url: string): Promise<cheerio.CheerioAPI> {
    const base = getStoredBaseUrl(DEFAULT_BASE_URL);
    if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
    const doReq = (targetUrl: string, origin: string) => Application.scheduleRequest({
        url: targetUrl,
        method: 'GET',
        headers: { Referer: `${origin}/`, 'User-Agent': cachedUserAgent },
    });

    let res: any;
    let data: ArrayBuffer;
    try {
        [res, data] = await doReq(url, base);
    } catch (err) {
        const nextDomain = await probeNextNumberedDomain(base, async (candidate) => {
            const [r] = await doReq(`${candidate}/`, candidate);
            return r.status >= 200 && r.status < 400;
        });
        if (!nextDomain) throw err;
        [res, data] = await doReq(url.replace(base, nextDomain), nextDomain);
    }
    const html = Application.arrayBufferToUTF8String(data);
    detectRedirectOrigin({ responseUrl: res?.url, html }, base);
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`TopTruyen: HTTP ${res.status}`);
    }
    return cheerio.load(html);
}

async function ensureGenres(): Promise<{ id: string; title: string }[]> {
    if (cachedGenres.length > 0) return cachedGenres;
    const domain = getStoredBaseUrl(DEFAULT_BASE_URL);
    const $ = await fetchDoc(`${domain}/tim-truyen`);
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

class TopTruyenExtension {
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
            { id: 'viewest', title: 'Truyện Xem Nhiều Nhất', type: DiscoverSectionType.simpleCarousel },
            { id: 'hot', title: 'Truyện Hot Nhất', type: DiscoverSectionType.simpleCarousel },
            { id: 'new_updated', title: 'Truyện Mới Cập Nhật', type: DiscoverSectionType.simpleCarousel },
            { id: 'new_added', title: 'Truyện Mới Thêm Gần Đây', type: DiscoverSectionType.simpleCarousel },
            { id: 'full', title: 'Truyện Đã Hoàn Thành', type: DiscoverSectionType.simpleCarousel },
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
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL);
        let url = `${domain}/`;
        switch (section.id) {
            case 'featured':
                url = `${domain}/`;
                break;
            case 'viewest':
                url = `${domain}/tim-truyen?status=2&sort=9&page=${page}`;
                break;
            case 'hot':
                url = `${domain}/hot?page=${page}`;
                break;
            case 'new_updated':
                url = `${domain}/?page=${page}`;
                break;
            case 'new_added':
                url = `${domain}/tim-truyen?status=2&sort=1&page=${page}`;
                break;
            case 'full':
                url = `${domain}/tim-truyen?status=1&sort=2&page=${page}`;
                break;
            default:
                return { items: [] };
        }

        const $ = await fetchDoc(url);
        if (section.id === 'featured') {
            const tiles = parser.parseFeaturedSection($) as any[];
            return { items: to09CarouselItems(tiles, true) };
        }
        const tiles = parser.parseSection($) as any[];
        const items = to09CarouselItems(tiles, false);
        return items.length && !isLastPage($) ? { items, metadata: page + 1 } : { items };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: '', label: 'Mặc định' },
            { id: '9', label: 'Xem nhiều nhất' },
            { id: '0', label: 'Mới cập nhật' },
            { id: '1', label: 'Truyện mới' },
            { id: '2', label: 'Theo dõi nhiều' },
        ];
    }

    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        const genres = await ensureGenres();
        return new AdvancedFilterForm(
            [
                { id: 'genres', title: 'Thể Loại', items: genres, maxItemCount: 5 },
                {
                    id: 'status',
                    title: 'Trạng Thái',
                    items: [
                        { id: '2', title: 'Đang tiến hành' },
                        { id: '1', title: 'Hoàn thành' },
                    ],
                    maxItemCount: 1,
                },
            ],
            query.metadata as Record<string, unknown> | undefined,
        );
    }

    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata?: unknown, sortingOption?: { id: string }): Promise<PagedResults<SearchResultItem>> {
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL);
        const genresArr = Array.isArray(query.metadata?.genres)
            ? query.metadata.genres
            : typeof query.metadata?.genre === 'string' && query.metadata.genre
                ? [query.metadata.genre]
                : [];
        const statusArr = Array.isArray(query.metadata?.status) ? query.metadata.status : [];
        const sort = sortingOption?.id ? `&sort=${encodeURIComponent(sortingOption.id)}` : '';
        const status = statusArr[0] ? `&status=${encodeURIComponent(String(statusArr[0]))}` : '';
        const url = `${domain}/tim-truyen` + encodeURI(`?keyword=${query.title ?? ''}&genres=${genresArr.join(',')}&page=${page}`) + status + sort;
        const $ = await fetchDoc(url);
        const tiles = parser.parseSection($) as any[];
        const items = to09SearchItems(tiles);
        return items.length && !isLastPage($) ? { items, metadata: page + 1 } : { items };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${domain}/truyen-tranh/${mangaId}`);
        const legacy = parser.parseMangaDetails($, mangaId);
        return to09SourceManga(legacy, ContentRating.EVERYONE, `${domain}/truyen-tranh/${mangaId}`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${domain}/truyen-tranh/${sourceManga.mangaId}`);
        return to09Chapters(parser.parseChapterList($) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${domain}/truyen-tranh/${chapter.chapterId}`);
        const pages = parser.parseChapterDetails($);
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages,
        };
    }
}

export const TopTruyen = expose09Extension(new TopTruyenExtension());
