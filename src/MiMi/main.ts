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
import { Parser } from './MiMiParser';
import { DEFAULT_BASE_URL } from './MiMiSetting';

installLegacyAppShim();

const parser = new Parser();
const cookieStorageInterceptor = new CookieStorageInterceptor({ storage: 'stateManager' });
let cachedUserAgent = '';
let cachedGenres: { id: string; title: string }[] = [];

class MiMiInterceptor extends PaperbackInterceptor {
    constructor() {
        super('mimi_interceptor');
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

const interceptor = new MiMiInterceptor();

async function apiRequest(endpoint: string, params = ''): Promise<any> {
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
    const url = `${baseUrl}/api/${endpoint}${params ? `?${params}` : ''}`;
    const cookies = cookieStorageInterceptor.cookiesForUrl(url);
    const cookieHeader = cookies.length ? cookies.map(c => `${c.name}=${c.value}`).join('; ') : undefined;
    const [res, data] = await Application.scheduleRequest({
        url,
        method: 'GET',
        headers: {
            Accept: 'application/json',
            Referer: `${baseUrl}/`,
            'User-Agent': cachedUserAgent,
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        },
    });
    const text = Application.arrayBufferToUTF8String(data);
    if (res.status === 403 || res.status === 503 || text.includes('Just a moment...') || text.includes('cf-challenge')) {
        throw new CloudflareError({
            url: `${baseUrl}/`,
            method: 'GET',
            headers: { Referer: `${baseUrl}/`, 'User-Agent': cachedUserAgent },
        });
    }
    if (res.status < 200 || res.status >= 300 || !text) {
        throw new Error(`MiMi: HTTP ${res.status}`);
    }
    return JSON.parse(text);
}

async function ensureGenres(): Promise<{ id: string; title: string }[]> {
    if (cachedGenres.length > 0) return cachedGenres;
    try {
        const res = await apiRequest('genres');
        const tagSections = parser.parseTags(res) as any[];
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

class MiMiExtension {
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
            { id: 'genre_183_223', title: 'Private Section', type: DiscoverSectionType.simpleCarousel },
            { id: 'album_1665', title: 'Peak', type: DiscoverSectionType.simpleCarousel },
            { id: 'album_245', title: 'Peak 2', type: DiscoverSectionType.simpleCarousel },
            { id: 'album_6414', title: 'Art siêu nứng', type: DiscoverSectionType.simpleCarousel },
            { id: 'album_4805', title: 'Art siêu nứng 2', type: DiscoverSectionType.simpleCarousel },
            { id: 'album_605', title: 'Đáng theo dõi', type: DiscoverSectionType.simpleCarousel },
            { id: 'album_1426', title: 'Hidden Gem', type: DiscoverSectionType.simpleCarousel },
            { id: 'album_156', title: 'Cool Art', type: DiscoverSectionType.simpleCarousel },
            { id: 'popular', title: 'Phổ Biến Nhất', type: DiscoverSectionType.featured },
            { id: 'latest', title: 'Mới Cập Nhật', type: DiscoverSectionType.simpleCarousel },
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
        let response: any;
        switch (section.id) {
            case 'genre_183_223':
                response = await apiRequest('manga/advanced-search', `genre=183,223&exclude_genre=196,213,184,308,349,351,381&page=${page}&page_size=25`);
                break;
            case 'album_1665':
            case 'album_245':
            case 'album_6414':
            case 'album_4805':
            case 'album_605':
            case 'album_1426':
            case 'album_156':
                response = await apiRequest(`albums/${section.id.replace('album_', '')}/manga`, `page=${page}&page_size=25`);
                break;
            case 'popular':
                response = await apiRequest('manga', `sort=views&exclude_genre=196&page=${page}&page_size=25`);
                break;
            case 'latest':
                response = await apiRequest('manga', `sort=updated_at&exclude_genre=196&page=${page}&page_size=25`);
                break;
            default:
                return { items: [] };
        }

        const items = to09CarouselItems(parser.parseSearchResults(response.items ?? []) as any[], section.id === 'popular');
        const totalPage = typeof response.totalPage === 'number' ? response.totalPage : typeof response.total_pages === 'number' ? response.total_pages : undefined;
        const hasMore = items.length >= 25 && (totalPage === undefined || page < totalPage);
        return hasMore ? { items, metadata: page + 1 } : { items };
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: 'updated_at', label: 'Mới cập nhật' },
            { id: 'views', label: 'Phổ biến nhất' },
            { id: 'likes', label: 'Yêu thích nhiều' },
        ];
    }

    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        const genres = await ensureGenres();
        return new AdvancedFilterForm(
            [
                { id: 'genres', title: 'Bao gồm thể loại', items: genres, maxItemCount: 5 },
                { id: 'exclude', title: 'Loại trừ thể loại', items: genres, maxItemCount: 5 },
            ],
            query.metadata as Record<string, unknown> | undefined,
        );
    }

    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata?: unknown, sortingOption?: { id: string }): Promise<PagedResults<SearchResultItem>> {
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const genres = Array.isArray(query.metadata?.genres) ? query.metadata.genres.map(String) : [];
        const exclude = Array.isArray(query.metadata?.exclude) ? query.metadata.exclude.map(String) : [];
        const sort = sortingOption?.id ? `&sort=${encodeURIComponent(sortingOption.id)}` : '';

        let endpoint: string;
        let params: string;
        if (query.title?.trim()) {
            endpoint = 'manga/search';
            params = `title=${encodeURIComponent(query.title.trim())}&page=${page}&page_size=25${sort}`;
        } else if (genres.length === 1 && genres[0].startsWith('author:')) {
            endpoint = 'manga/advanced-search';
            params = `author=${encodeURIComponent(genres[0].replace('author:', ''))}&page=${page}&page_size=25${sort}`;
        } else if (genres.length > 0 || exclude.length > 0) {
            endpoint = 'manga/advanced-search';
            params = `genre=${encodeURIComponent(genres.join(','))}&exclude_genre=${encodeURIComponent(exclude.join(','))}&page=${page}&page_size=25${sort}`;
        } else {
            endpoint = 'manga';
            params = `page=${page}&page_size=25${sort || '&sort=updated_at'}`;
        }

        const response = await apiRequest(endpoint, params);
        const items = to09SearchItems(parser.parseSearchResults(response.items ?? []) as any[]);
        const totalPage = typeof response.totalPage === 'number' ? response.totalPage : typeof response.total_pages === 'number' ? response.total_pages : undefined;
        const hasMore = items.length >= 25 && (totalPage === undefined || page < totalPage);
        return hasMore ? { items, metadata: page + 1 } : { items };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const response = await apiRequest(`manga/${mangaId}`);
        return to09SourceManga(parser.parseMangaDetails(response, mangaId), ContentRating.MATURE, `${baseUrl}/manga/${mangaId}`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const response = await apiRequest(`manga/${sourceManga.mangaId}/chapters`);
        return to09Chapters(parser.parseChaptersList(response, sourceManga.mangaId) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const realChapterId = chapter.chapterId.includes('/') ? chapter.chapterId.split('/')[1] : chapter.chapterId;
        const response = await apiRequest(`chapters/${realChapterId}`);
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages: parser.parseChapterDetails(response),
        };
    }
}

export const MiMi = expose09Extension(new MiMiExtension());
