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
import { Parser } from './TruyenQQParser';

installLegacyAppShim();

const DEFAULT_BASE_URL = 'https://truyenqqko.com';
const parser = new Parser();
const cookieStorageInterceptor = new CookieStorageInterceptor({ storage: 'stateManager' });
let cachedUserAgent = '';
let cachedGenres: { id: string; title: string }[] = [];

function isLastPage($: cheerio.CheerioAPI): boolean {
    const current = $('div.page_redirect > a > p.active').text();
    const lastLinkHref = $('div.page_redirect > a').last().attr('href');
    if (current && lastLinkHref) {
        const total = lastLinkHref.match(/trang-(\d+)/)?.[1];
        if (total) return (+total) === (+current);
    }
    return true;
}

class TruyenQQInterceptor extends PaperbackInterceptor {
    constructor() {
        super('truyenqq_interceptor');
    }

    override async interceptRequest(request: Request): Promise<Request> {
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL) + '/';
        await cookieStorageInterceptor.interceptRequest(request);
        const cookies = cookieStorageInterceptor.cookiesForUrl(request.url);
        const cookieHeader = cookies.length ? cookies.map(c => `${c.name}=${c.value}`).join('; ') : undefined;
        if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
        request.headers = {
            Referer: domain,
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

const interceptor = new TruyenQQInterceptor();

async function fetchDoc(url: string): Promise<cheerio.CheerioAPI> {
    const domain = getStoredBaseUrl(DEFAULT_BASE_URL) + '/';
    if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
    const cookies = cookieStorageInterceptor.cookiesForUrl(url);
    const cookieHeader = cookies.length ? cookies.map(c => `${c.name}=${c.value}`).join('; ') : undefined;
    const [res, data] = await Application.scheduleRequest({
        url,
        method: 'GET',
        headers: {
            Referer: domain,
            'User-Agent': cachedUserAgent,
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        },
    });
    const html = Application.arrayBufferToUTF8String(data);
    if (res.status === 403 || res.status === 503 || html.includes('Just a moment...') || html.includes('cf-challenge')) {
        throw new CloudflareError({
            url: domain,
            method: 'GET',
            headers: { Referer: domain, 'User-Agent': cachedUserAgent },
        });
    }
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`TruyenQQ: HTTP ${res.status}`);
    }
    return cheerio.load(html);
}

async function ensureGenres(): Promise<{ id: string; title: string }[]> {
    if (cachedGenres.length > 0) return cachedGenres;
    const domain = getStoredBaseUrl(DEFAULT_BASE_URL);
    const $ = await fetchDoc(`${domain}/tim-kiem-nang-cao`);
    const tagSections = parser.parseTags($) as any[];
    const items: { id: string; title: string }[] = [];
    for (const sec of tagSections) {
        for (const t of sec.tags ?? []) {
            if (t.id && t.label && !String(t.id).includes('.')) {
                items.push({ id: String(t.id), title: String(t.label) });
            }
        }
    }
    cachedGenres = items;
    return items;
}

class TruyenQQExtension {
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
            { id: 'featured', title: 'Truyện Đề Cử', type: DiscoverSectionType.featured },
            { id: 'hot', title: 'Truyện Yêu Thích', type: DiscoverSectionType.simpleCarousel },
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

        const domain = getStoredBaseUrl(DEFAULT_BASE_URL);
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        let url = `${domain}/`;
        switch (section.id) {
            case 'featured':
                url = `${domain}/`;
                break;
            case 'hot':
                url = `${domain}/truyen-yeu-thich/trang-${page}`;
                break;
            case 'new_updated':
                url = `${domain}/truyen-moi-cap-nhat/trang-${page}`;
                break;
            case 'new_added':
                url = `${domain}/truyen-tranh-moi/trang-${page}`;
                break;
            case 'full':
                url = `${domain}/truyen-hoan-thanh/trang-${page}?status=2`;
                break;
            default:
                return { items: [] };
        }

        const $ = await fetchDoc(url);
        if (section.id === 'featured') {
            return { items: to09CarouselItems(parser.parseFeaturedSection($) as any[], true) };
        }
        const items = to09CarouselItems(parser.parseSearchResults($) as any[], false);
        return items.length && !isLastPage($) ? { items, metadata: page + 1 } : { items };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: '0', label: 'Ngày đăng giảm dần' },
            { id: '2', label: 'Ngày cập nhật giảm dần' },
            { id: '4', label: 'Lượt xem giảm dần' },
        ];
    }

    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        const genres = await ensureGenres();
        return new AdvancedFilterForm(
            [
                { id: 'genres', title: 'Bao gồm thể loại', items: genres, maxItemCount: 5 },
                { id: 'exclude', title: 'Loại trừ thể loại', items: genres, maxItemCount: 5 },
                {
                    id: 'status',
                    title: 'Trạng Thái',
                    items: [
                        { id: '-1', title: 'Tất cả' },
                        { id: '0', title: 'Đang tiến hành' },
                        { id: '2', title: 'Hoàn thành' },
                    ],
                    maxItemCount: 1,
                },
            ],
            query.metadata as Record<string, unknown> | undefined,
        );
    }

    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata?: unknown, sortingOption?: { id: string }): Promise<PagedResults<SearchResultItem>> {
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL);
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const genres = Array.isArray(query.metadata?.genres) ? query.metadata.genres.map(String) : [];
        const exgenres = Array.isArray(query.metadata?.exclude) ? query.metadata.exclude.map(String) : [];
        const statusArr = Array.isArray(query.metadata?.status) ? query.metadata.status.map(String) : [];
        const status = statusArr[0] ?? '-1';
        const sort = sortingOption?.id ?? '0';
        const paramExgenres = exgenres.length ? `&notcategory=${exgenres.join(',')}` : '';
        const path = query.title?.trim() ? 'tim-kiem' : 'tim-kiem-nang-cao';
        const url = `${domain}/${path}/trang-${page}` + encodeURI(
            `?q=${query.title ?? ''}&category=${genres.join(',')}${paramExgenres}&country=0&status=${status}&minchapter=0&sort=${sort}`,
        );
        const $ = await fetchDoc(url);
        const items = to09SearchItems(parser.parseSearchResults($) as any[]);
        return items.length && !isLastPage($) ? { items, metadata: page + 1 } : { items };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const domain = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${domain}/truyen-tranh/${mangaId}`);
        return to09SourceManga(parser.parseMangaDetails($, mangaId), ContentRating.EVERYONE, `${domain}/truyen-tranh/${mangaId}`);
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

export const TruyenQQ = expose09Extension(new TruyenQQExtension());
