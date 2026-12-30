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
    to09SearchItems,
} from '../native09Common';
import {
    decodeHTMLEntity,
    isLastPage,
    normalizeUrl,
    parseSearch,
    parseViewMore,
} from './Doctruyen3QParser';
import { DEFAULT_BASE_URL } from './Doctruyen3QSetting';

installLegacyAppShim();

const cookieStorageInterceptor = new CookieStorageInterceptor({ storage: 'stateManager' });
let cachedUserAgent = '';
let cachedGenres: { id: string; title: string }[] = [];

function resolveUrl(target: string, baseUrl: string): string {
    const trimmed = target.trim();
    if (/^https?:\/\//i.test(trimmed)) return trimmed.replace(/^https?:\/\/[^/]+/i, baseUrl);
    return `${baseUrl}/${trimmed.replace(/^\/+/, '')}`;
}

function convertTime(timeAgo: string): Date {
    if (!timeAgo) return new Date();
    let trimmed = Number((/\d*/.exec(timeAgo) ?? [])[0]);
    trimmed = (trimmed === 0 && timeAgo.includes('a')) ? 1 : trimmed;
    if (timeAgo.includes('giây') || timeAgo.includes('secs')) return new Date(Date.now() - trimmed * 1000);
    if (timeAgo.includes('phút')) return new Date(Date.now() - trimmed * 60000);
    if (timeAgo.includes('giờ')) return new Date(Date.now() - trimmed * 3600000);
    if (timeAgo.includes('ngày')) return new Date(Date.now() - trimmed * 86400000);
    if (timeAgo.includes('tuần')) return new Date(Date.now() - trimmed * 86400000 * 7);
    if (timeAgo.includes('tháng')) return new Date(Date.now() - trimmed * 86400000 * 28);
    if (timeAgo.includes('năm')) return new Date(Date.now() - trimmed * 31556952000);
    return new Date();
}

class Doctruyen3QInterceptor extends PaperbackInterceptor {
    constructor() {
        super('doctruyen3q_interceptor');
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

const interceptor = new Doctruyen3QInterceptor();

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
        throw new Error(`Doctruyen3Q: HTTP ${res.status}`);
    }
    return cheerio.load(html);
}

async function ensureGenres(): Promise<{ id: string; title: string }[]> {
    if (cachedGenres.length > 0) return cachedGenres;
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    const $ = await fetchDoc(`${baseUrl}/tim-truyen`);
    const items: { id: string; title: string }[] = [];
    for (const tag of $('.categories-detail li:not(.active) > a').toArray()) {
        const title = decodeHTMLEntity($(tag).text());
        const slug = $(tag).attr('href')?.split('/').pop();
        if (slug && title) items.push({ id: slug, title });
    }
    cachedGenres = items;
    return items;
}

class Doctruyen3QExtension {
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
            { id: 'hot', title: 'Truyện Hot', type: DiscoverSectionType.simpleCarousel },
            { id: 'new_updated', title: 'Truyện mới cập nhật', type: DiscoverSectionType.simpleCarousel },
            { id: 'boy', title: 'Truyện Tranh Con Trai', type: DiscoverSectionType.simpleCarousel },
            { id: 'girl', title: 'Truyện Tranh Con Gái', type: DiscoverSectionType.simpleCarousel },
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

        if (section.id === 'featured') {
            const $home = await fetchDoc(`${baseUrl}/`);
            const featuredItems: any[] = [];
            for (const el of $home('.owl-carousel .slide-item').toArray()) {
                const title = decodeHTMLEntity($home('.slide-info > h3 > a', el).text());
                const rawImg = $home('a > img', el).attr('data-src') || $home('a > img', el).attr('src');
                const image = normalizeUrl(rawImg, baseUrl);
                const id = $home('.slide-info > h3 > a', el).attr('href')?.trim() || title;
                const subtitleText = decodeHTMLEntity($home('.detail-slide > a', el).text()) || undefined;
                if (id) featuredItems.push({ mangaId: id, image, title: title || id, subtitleText });
            }
            return { items: to09CarouselItems(featuredItems, true) };
        }

        const pathMap: Record<string, string> = {
            hot: `${baseUrl}/hot?page=${page}`,
            new_updated: `${baseUrl}/?page=${page}`,
            boy: `${baseUrl}/truyen-con-trai?page=${page}`,
            girl: `${baseUrl}/truyen-con-gai?page=${page}`,
        };
        const url = pathMap[section.id];
        if (!url) return { items: [] };

        const $ = await fetchDoc(url);
        const tiles = parseViewMore($, section.id, baseUrl) as any[];
        const items = to09CarouselItems(tiles, false);
        return !isLastPage($) && items.length > 0 ? { items, metadata: page + 1 } : { items };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: '1', label: 'Ngày cập nhật' },
            { id: '2', label: 'Truyện mới' },
            { id: '3', label: 'Top all' },
            { id: '4', label: 'Top tháng' },
            { id: '5', label: 'Top tuần' },
        ];
    }

    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        const genres = await ensureGenres();
        return new AdvancedFilterForm(
            [
                { id: 'genres', title: 'Thể Loại', items: genres, maxItemCount: 1 },
                {
                    id: 'status',
                    title: 'Trạng Thái',
                    items: [
                        { id: '2', title: 'Tất cả' },
                        { id: '0', title: 'Đang tiến hành' },
                        { id: '1', title: 'Hoàn thành' },
                    ],
                    maxItemCount: 1,
                },
            ],
            query.metadata as Record<string, unknown> | undefined,
        );
    }

    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata?: unknown, sortingOption?: { id: string }): Promise<PagedResults<SearchResultItem>> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const genres = Array.isArray(query.metadata?.genres) ? query.metadata.genres.map(String) : [];
        const statusArr = Array.isArray(query.metadata?.status) ? query.metadata.status.map(String) : [];
        const cate = genres[0] || '';
        const status = statusArr[0] || '2';
        const sort = sortingOption?.id || '1';

        const url = encodeURI(`${baseUrl}/tim-truyen/${cate}?keyword=${query.title ?? ''}&sort=${sort}&status=${status}&page=${page}`);
        const $ = await fetchDoc(url);
        const items = to09SearchItems(parseSearch($, baseUrl) as any[]);
        return !isLastPage($) && items.length > 0 ? { items, metadata: page + 1 } : { items };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const url = resolveUrl(mangaId, baseUrl);
        const $ = await fetchDoc(url);

        const tags = $('.info-detail-comic > .category > .detail-info > a').toArray().map(t => ({
            id: $(t).attr('href')?.trim() || decodeHTMLEntity($(t).text()),
            title: decodeHTMLEntity($(t).text()),
        })).filter(t => t.title);
        const author = decodeHTMLEntity($('.info-detail-comic > .author > .detail-info').text()) || 'Đang cập nhật';
        const status = $('.info-detail-comic > .status > .detail-info > span').text().trim() || 'Đang tiến hành';
        const synopsis = decodeHTMLEntity($('.summary-content > p').text());
        const rawImage = $('.image-info img').attr('data-original')
            || $('.image-info img').attr('src')
            || $('meta[property="og:image"]').attr('content')
            || '';
        const thumbnailUrl = normalizeUrl(rawImage, baseUrl);
        const primaryTitle = decodeHTMLEntity($('.title-manga').first().text())
            || decodeHTMLEntity($('h1').first().text())
            || mangaId;

        return {
            mangaId,
            mangaInfo: {
                primaryTitle,
                secondaryTitles: [],
                thumbnailUrl,
                synopsis,
                author,
                artist: author,
                status,
                tagGroups: [{ id: '0', title: 'Thể loại', tags }],
                contentRating: ContentRating.MATURE,
                shareUrl: url,
            },
        };
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(resolveUrl(sourceManga.mangaId, baseUrl));
        const chapters: Chapter[] = [];
        const rows = $('#list-chapter-dt > nav > ul > li:not(:first-child)').toArray();
        for (let i = 0; i < rows.length; i++) {
            const obj = rows[i];
            const link = $('.chapters > a', obj);
            const id = link.attr('href')?.trim();
            if (!id) continue;
            const title = decodeHTMLEntity(link.text()) || `Chương ${rows.length - i}`;
            const numMatch = title.match(/(\d+(?:\.\d+)?)/);
            const chapNum = numMatch ? parseFloat(numMatch[1]) : (rows.length - i);
            chapters.push({
                chapterId: id,
                sourceManga,
                title,
                chapNum: isNaN(chapNum) ? (rows.length - i) : chapNum,
                langCode: 'vi',
                publishDate: convertTime($('div:nth-child(2)', obj).text().trim()),
                sortingIndex: i,
            });
        }
        return chapters;
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(resolveUrl(chapter.chapterId, baseUrl));
        const pages: string[] = [];
        for (const obj of $('.list-image-detail img').toArray()) {
            const link = $(obj).attr('data-original') || $(obj).attr('data-src') || $(obj).attr('src');
            const normalized = normalizeUrl(link, baseUrl);
            if (normalized) pages.push(normalized);
        }
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages,
        };
    }
}

export const Doctruyen3Q = expose09Extension(new Doctruyen3QExtension());
