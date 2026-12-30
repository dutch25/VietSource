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
import { HentaiFoxParser } from './HentaiFoxParser';
import { DEFAULT_BASE_URL } from './HentaiFoxSetting';

installLegacyAppShim();

const parser = new HentaiFoxParser();
let cachedUserAgent = '';
let cachedGenres: { id: string; title: string }[] = [];

const POPULAR_PARODIES = [
    { slug: 'fate-grand-order', title: 'Popular Parody: Fate/Grand Order' },
    { slug: 'blue-archive', title: 'Popular Parody: Blue Archive' },
    { slug: 'genshin-impact', title: 'Popular Parody: Genshin Impact' },
    { slug: 'naruto', title: 'Popular Parody: Naruto' },
    { slug: 'one-piece', title: 'Popular Parody: One Piece' },
    { slug: 'pokemon', title: 'Popular Parody: Pokemon' },
    { slug: 'dragon-ball-z', title: 'Popular Parody: Dragon Ball Z' },
    { slug: 'my-hero-academia', title: 'Popular Parody: My Hero Academia' },
    { slug: 'azur-lane', title: 'Popular Parody: Azur Lane' },
    { slug: 'hololive', title: 'Popular Parody: Hololive' },
    { slug: 'touhou-project', title: 'Popular Parody: Touhou Project' },
    { slug: 'kantai-collection', title: 'Popular Parody: Kantai Collection' },
    { slug: 'neon-genesis-evangelion', title: 'Popular Parody: Evangelion' },
    { slug: 'sword-art-online', title: 'Popular Parody: Sword Art Online' },
    { slug: 'to-love-ru', title: 'Popular Parody: To LOVE-Ru' },
];

class HentaiFoxInterceptor extends PaperbackInterceptor {
    constructor() {
        super('hentaifox_interceptor');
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

const interceptor = new HentaiFoxInterceptor();

async function fetchDoc(url: string, opts?: { method?: 'GET' | 'POST'; headers?: Record<string, string>; body?: string }): Promise<cheerio.CheerioAPI> {
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    if (!cachedUserAgent) cachedUserAgent = await Application.getDefaultUserAgent();
    const [res, data] = await Application.scheduleRequest({
        url,
        method: opts?.method ?? 'GET',
        headers: {
            Referer: `${baseUrl}/`,
            'User-Agent': cachedUserAgent,
            ...(opts?.headers ?? {}),
        },
        ...(opts?.body ? { body: opts.body } : {}),
    });
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`HentaiFox: HTTP ${res.status}`);
    }
    return cheerio.load(Application.arrayBufferToUTF8String(data));
}

async function ensureGenres(): Promise<{ id: string; title: string }[]> {
    if (cachedGenres.length > 0) return cachedGenres;
    try {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/tags/`);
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

class HentaiFoxExtension {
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
            { id: 'popular', title: 'Popular Doujinshi', type: DiscoverSectionType.simpleCarousel },
            { id: 'weekly_top_rated', title: 'Weekly Featured: Top Rated', type: DiscoverSectionType.simpleCarousel },
            { id: 'weekly_most_fapped', title: 'Weekly Featured: Most Fapped', type: DiscoverSectionType.simpleCarousel },
            { id: 'weekly_top_faved', title: 'Weekly Featured: Top Faved', type: DiscoverSectionType.simpleCarousel },
            { id: 'private1', title: 'Private Section 1', type: DiscoverSectionType.simpleCarousel },
            { id: 'private2', title: 'Private Section 2', type: DiscoverSectionType.simpleCarousel },
            ...POPULAR_PARODIES.map(p => ({
                id: `parody_${p.slug}`,
                title: p.title,
                type: DiscoverSectionType.simpleCarousel,
            })),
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
        const pagePath = page > 1 ? `pag/${page}/` : '';

        if (section.id === 'weekly_top_rated') {
            const $ = await fetchDoc(`${baseUrl}/`);
            return { items: to09CarouselItems(parser.parseSidebarList($, baseUrl, '#middle_sidebar a[href*="/gallery/"]') as any[], false) };
        }
        if (section.id === 'weekly_most_fapped' || section.id === 'weekly_top_faved') {
            const $home = await fetchDoc(`${baseUrl}/`);
            const csrfToken = $home('meta[name="csrf-token"]').attr('content') ?? '';
            const sidebarType = section.id === 'weekly_most_fapped' ? 'top_fapped' : 'top_faved';
            const $side = await fetchDoc(`${baseUrl}/includes/sidebar.php`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'X-Requested-With': 'XMLHttpRequest',
                    Origin: baseUrl,
                    ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}),
                },
                body: `type=${encodeURIComponent(sidebarType)}`,
            });
            return { items: to09CarouselItems(parser.parseSidebarList($side, baseUrl) as any[], false) };
        }

        let url = `${baseUrl}/${pagePath}`;
        if (section.id === 'private1') url = `${baseUrl}/tag/anal/popular/${pagePath}`;
        else if (section.id === 'private2') url = `${baseUrl}/tag/anal/${pagePath}`;
        else if (section.id === 'popular') url = `${baseUrl}/category/doujinshi/popular/${pagePath}`;
        else if (section.id.startsWith('parody_')) {
            url = `${baseUrl}/parody/${section.id.slice('parody_'.length)}/popular/${pagePath}`;
        }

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

        let url: string;
        if (keyword) {
            url = `${baseUrl}/search/?q=${encodeURIComponent(keyword)}&page=${page}`;
        } else if (genres[0]) {
            const parts = genres[0].split(':');
            const type = parts.length > 1 ? parts[0] : 'tag';
            const slug = parts.length > 1 ? parts[1] : genres[0];
            const pop = sortingOption?.id === 'popular' ? 'popular/' : '';
            const pagePath = page > 1 ? `pag/${page}/` : '';
            url = `${baseUrl}/${type}/${encodeURIComponent(slug)}/${pop}${pagePath}`;
        } else {
            const pagePath = page > 1 ? `pag/${page}/` : '';
            url = sortingOption?.id === 'popular'
                ? `${baseUrl}/category/doujinshi/popular/${pagePath}`
                : `${baseUrl}/${pagePath}`;
        }

        const $ = await fetchDoc(url);
        const { items, hasNextPage } = parser.parseGalleryList($, baseUrl);
        const mapped = to09SearchItems(items as any[]);
        return hasNextPage && mapped.length > 0 ? { items: mapped, metadata: page + 1 } : { items: mapped };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/gallery/${mangaId}/`);
        return to09SourceManga(parser.parseMangaDetails($, mangaId, baseUrl), ContentRating.ADULT, `${baseUrl}/gallery/${mangaId}/`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/gallery/${sourceManga.mangaId}/`);
        return to09Chapters(parser.parseChapters($, sourceManga.mangaId) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = await fetchDoc(`${baseUrl}/gallery/${chapter.sourceManga.mangaId}/`);
        const pages = parser.parseChapterPages($, baseUrl);
        if (pages.length === 0) {
            throw new Error(`No pages found for gallery ${chapter.sourceManga.mangaId}`);
        }
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages,
        };
    }
}

export const HentaiFox = expose09Extension(new HentaiFoxExtension());
