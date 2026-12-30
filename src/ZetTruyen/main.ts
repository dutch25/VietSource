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
import { Parser } from './ZetTruyenParser';
import { DEFAULT_BASE_URL } from './ZetTruyenSetting';

installLegacyAppShim();

const parser = new Parser();
const cookieStorageInterceptor = new CookieStorageInterceptor({ storage: 'stateManager' });
let cachedUserAgent = '';
let cachedGenres: { id: string; title: string }[] = [];

function isLastPage($: cheerio.CheerioAPI, currentPage: number): boolean {
    return $(`a[href*="page=${currentPage + 1}"]`).length === 0 && $('a[rel="next"]').length === 0;
}

class ZetTruyenInterceptor extends PaperbackInterceptor {
    constructor() {
        super('zettruyen_interceptor');
    }

    override async interceptRequest(request: Request): Promise<Request> {
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL);
        await cookieStorageInterceptor.interceptRequest(request);
        const cookies = cookieStorageInterceptor.cookiesForUrl(request.url);
        const cookieHeader = cookies.length ? cookies.map(c => `${c.name}=${c.value}`).join('; ') : undefined;
        if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
        request.headers = {
            Referer: `${domain}/`,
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

const interceptor = new ZetTruyenInterceptor();

async function fetchRaw(url: string): Promise<string> {
    const domain = getStoredBaseUrl(DEFAULT_BASE_URL);
    if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
    const doReq = async (targetUrl: string, base: string) => {
        const cookies = cookieStorageInterceptor.cookiesForUrl(targetUrl);
        const cookieHeader = cookies.length ? cookies.map(c => `${c.name}=${c.value}`).join('; ') : undefined;
        return Application.scheduleRequest({
            url: targetUrl,
            method: 'GET',
            headers: {
                Referer: `${base}/`,
                'User-Agent': cachedUserAgent,
                ...(cookieHeader ? { Cookie: cookieHeader } : {}),
            },
        });
    };

    let res: any;
    let data: ArrayBuffer;
    try {
        [res, data] = await doReq(url, domain);
    } catch (err) {
        const nextDomain = await probeNextNumberedDomain(domain, async (candidate) => {
            const [r] = await doReq(`${candidate}/`, candidate);
            return r.status >= 200 && r.status < 400;
        });
        if (!nextDomain) throw err;
        [res, data] = await doReq(url.replace(domain, nextDomain), nextDomain);
    }
    const text = Application.arrayBufferToUTF8String(data);
    detectRedirectOrigin({ responseUrl: res?.url, html: text }, domain);
    if (res.status === 403 || res.status === 503 || text.includes('Just a moment...') || text.includes('cf-challenge')) {
        const latestDomain = getStoredBaseUrl(DEFAULT_BASE_URL);
        throw new CloudflareError({
            url: `${latestDomain}/`,
            method: 'GET',
            headers: { Referer: `${latestDomain}/`, 'User-Agent': cachedUserAgent },
        });
    }
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`ZetTruyen: HTTP ${res.status}`);
    }
    return text;
}

async function ensureGenres(): Promise<{ id: string; title: string }[]> {
    if (cachedGenres.length > 0) return cachedGenres;
    const domain = getStoredBaseUrl(DEFAULT_BASE_URL);
    const $ = cheerio.load(await fetchRaw(`${domain}/tim-kiem-nang-cao`));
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

class ZetTruyenExtension {
    async initialise(): Promise<void> {
        cachedUserAgent = await Application.getDefaultUserAgent();
        interceptor.registerInterceptor();
    }

    async saveCloudflareBypassCookies(cookies: Cookie[]): Promise<void> {
        for (const c of cookies) cookieStorageInterceptor.setCookie(c);
    }

    async cloudflareBypassCompleted(request: Request, cookies: Cookie[], _localStorage: Record<string, string>): Promise<void> {
        detectRedirectOrigin({ responseUrl: request?.url }, getStoredBaseUrl(DEFAULT_BASE_URL));
        await this.saveCloudflareBypassCookies(cookies);
    }

    async getSettingsForm() {
        return new DomainSettingsForm(DEFAULT_BASE_URL);
    }

    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return [
            { id: 'featured', title: 'Truyện Đề Cử', type: DiscoverSectionType.featured },
            { id: 'trending', title: 'Đang Thịnh Hành', type: DiscoverSectionType.simpleCarousel },
            { id: 'new_updated', title: 'Mới Cập Nhật', type: DiscoverSectionType.simpleCarousel },
            { id: 'popular', title: 'Truyện Phổ Biến', type: DiscoverSectionType.simpleCarousel },
            { id: 'manhwa', title: 'Manhwa Tuyển Chọn', type: DiscoverSectionType.simpleCarousel },
            { id: 'chuyen_sinh', title: 'Chuyển Sinh - Xuyên Không', type: DiscoverSectionType.simpleCarousel },
            { id: 'action', title: 'Hành Động - Kịch Tính', type: DiscoverSectionType.simpleCarousel },
            { id: 'romance', title: 'Ngôn Tình - Lãng Mạn', type: DiscoverSectionType.simpleCarousel },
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

        const domain = getStoredBaseUrl(DEFAULT_BASE_URL);
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;

        if (section.id === 'featured' || section.id === 'trending' || (section.id === 'new_updated' && page === 1) || (section.id === 'popular' && page === 1)) {
            const $home = cheerio.load(await fetchRaw(domain));
            if (section.id === 'featured') {
                return { items: to09CarouselItems(parser.parseFeaturedSection($home, domain) as any[], true) };
            }
            const heading = section.id === 'trending' ? 'THỊNH HÀNH' : section.id === 'new_updated' ? 'MỚI CẬP NHẬT' : 'PHỔ BIẾN';
            const items = to09CarouselItems(parser.parseSectionByHeading($home, heading, domain) as any[], false);
            return section.id === 'trending' ? { items } : { items, metadata: 2 };
        }

        const catMap: Record<string, string> = {
            new_updated: `${domain}/tim-kiem-nang-cao?page=${page}`,
            popular: `${domain}/tim-kiem-nang-cao?page=${page}`,
            manhwa: `${domain}/the-loai/manhwa?page=${page}`,
            chuyen_sinh: `${domain}/the-loai/chuyen-sinh?page=${page}`,
            action: `${domain}/the-loai/action?page=${page}`,
            romance: `${domain}/the-loai/ngon-tinh?page=${page}`,
        };
        const url = catMap[section.id];
        if (!url) return { items: [] };

        const $ = cheerio.load(await fetchRaw(url));
        const items = to09CarouselItems(parser.parseMangaList($, domain) as any[], false);
        const hasNext = !isLastPage($, page) && items.length > 0;
        return hasNext ? { items, metadata: page + 1 } : { items };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: '', label: 'Mặc định' },
            { id: 'updated', label: 'Mới cập nhật' },
            { id: 'views', label: 'Xem nhiều' },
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
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL);
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const genresArr = Array.isArray(query.metadata?.genres) ? query.metadata.genres : [];
        const sort = sortingOption?.id ? `&sort=${encodeURIComponent(sortingOption.id)}` : '';

        let url = `${domain}/tim-kiem-nang-cao?page=${page}${sort}`;
        if (query.title?.trim()) {
            url = `${domain}/tim-kiem-nang-cao?q=${encodeURIComponent(query.title.trim())}&page=${page}${sort}`;
        } else if (genresArr[0]) {
            url = `${domain}/the-loai/${genresArr[0]}?page=${page}${sort}`;
        }

        const $ = cheerio.load(await fetchRaw(url));
        const items = to09SearchItems(parser.parseMangaList($, domain) as any[]);
        const hasNext = !isLastPage($, page) && items.length > 0;
        return hasNext ? { items, metadata: page + 1 } : { items };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = cheerio.load(await fetchRaw(`${domain}/truyen-tranh/${mangaId}`));
        return to09SourceManga(parser.parseMangaDetails($, mangaId), ContentRating.EVERYONE, `${domain}/truyen-tranh/${mangaId}`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL);
        const firstData = JSON.parse(await fetchRaw(`${domain}/api/comics/${sourceManga.mangaId}/chapters?page=1&per_page=100`));
        const allRawChapters: any[] = [...(firstData?.data?.chapters || [])];
        const lastPage = firstData?.data?.last_page || 1;

        if (lastPage > 1) {
            const rest = await Promise.all(
                Array.from({ length: lastPage - 1 }, (_, i) => i + 2).map(p =>
                    fetchRaw(`${domain}/api/comics/${sourceManga.mangaId}/chapters?page=${p}&per_page=100`)
                        .then(txt => JSON.parse(txt)?.data?.chapters || [])
                        .catch(() => []),
                ),
            );
            for (const chList of rest) allRawChapters.push(...chList);
        }
        return to09Chapters(parser.parseChapterList(allRawChapters, sourceManga.mangaId) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = cheerio.load(await fetchRaw(`${domain}/truyen-tranh/${chapter.sourceManga.mangaId}/${chapter.chapterId}`));
        const pages = parser.parseChapterDetails($);
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages,
        };
    }
}

export const ZetTruyen = expose09Extension(new ZetTruyenExtension());
