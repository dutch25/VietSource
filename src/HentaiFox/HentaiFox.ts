import {
    BadgeColor,
    Chapter,
    ChapterDetails,
    ContentRating,
    DUISection,
    HomeSection,
    HomeSectionType,
    PagedResults,
    Request,
    Response,
    SearchRequest,
    Source,
    SourceInfo,
    SourceIntents,
    SourceManga,
    TagSection,
} from '@paperback/types';
import type { CheerioAPI } from 'cheerio';
import { HentaiFoxParser } from './HentaiFoxParser';
import {
    DEFAULT_BASE_URL,
    domainSettings,
    getDomain,
    resetSettings,
} from './HentaiFoxSetting';

export const HentaiFoxInfo: SourceInfo = {
    version: '1.0.2',
    name: 'HentaiFox',
    icon: 'icon.png',
    author: 'Dutch25',
    authorWebsite: 'https://github.com/Dutch25',
    description: 'Extension for hentaifox.com - Hentai Galleries, Manga & Doujinshi',
    contentRating: ContentRating.ADULT,
    websiteBaseURL: DEFAULT_BASE_URL,
    sourceTags: [
        { text: 'Adult', type: BadgeColor.RED },
        { text: '18+', type: BadgeColor.YELLOW },
    ],
    intents:
        SourceIntents.MANGA_CHAPTERS |
        SourceIntents.HOMEPAGE_SECTIONS |
        SourceIntents.SETTINGS_UI,
};

export class HentaiFox extends Source {
    stateManager = App.createSourceStateManager();
    parser = new HentaiFoxParser();

    private async getBaseUrl(): Promise<string> {
        return await getDomain(this.stateManager);
    }

    readonly requestManager = App.createRequestManager({
        requestsPerSecond: 4,
        requestTimeout: 20000,
        interceptor: {
            interceptRequest: async (request: Request): Promise<Request> => {
                const baseUrl = await this.getBaseUrl();
                request.headers = {
                    ...(request.headers ?? {}),
                    'referer': `${baseUrl}/`,
                    'user-agent': await this.requestManager.getDefaultUserAgent(),
                };
                return request;
            },
            interceptResponse: async (response: Response): Promise<Response> => {
                return response;
            },
        },
    });

    override async getSourceMenu(): Promise<DUISection> {
        return App.createDUISection({
            id: 'main',
            header: 'Cài đặt nguồn HentaiFox',
            isHidden: false,
            rows: async () => [
                domainSettings(this.stateManager),
                resetSettings(this.stateManager),
            ],
        });
    }

    override getMangaShareUrl(mangaId: string): string {
        return `${DEFAULT_BASE_URL}/gallery/${mangaId}/`;
    }

    private async fetchHtml(url: string): Promise<CheerioAPI> {
        const request = App.createRequest({ url, method: 'GET' });
        const response = await this.requestManager.schedule(request, 1);
        return this.cheerio.load(response.data as string);
    }

    private readonly popularParodies = [
        { slug: 'fate-grand-order', title: 'Popular Parody: Fate/Grand Order' },
        { slug: 'blue-archive', title: 'Popular Parody: Blue Archive' },
        { slug: 'genshin-impact', title: 'Popular Parody: Genshin Impact' },
        { slug: 'naruto-hentai', title: 'Popular Parody: Naruto' },
        { slug: 'one-piece-hentai', title: 'Popular Parody: One Piece' },
        { slug: 'pokemon-xxx', title: 'Popular Parody: Pokemon' },
        { slug: 'dragon-ball-z-hentai', title: 'Popular Parody: Dragon Ball Z' },
        { slug: 'my-hero-academia-hentai', title: 'Popular Parody: My Hero Academia' },
        { slug: 'azur-lane', title: 'Popular Parody: Azur Lane' },
        { slug: 'hololive', title: 'Popular Parody: Hololive' },
        { slug: 'touhou-project', title: 'Popular Parody: Touhou Project' },
        { slug: 'kantai-collection', title: 'Popular Parody: Kantai Collection' },
        { slug: 'neon-genesis-evangelion', title: 'Popular Parody: Evangelion' },
        { slug: 'sword-art-online', title: 'Popular Parody: Sword Art Online' },
        { slug: 'to-love-ru', title: 'Popular Parody: To LOVE-Ru' },
    ];

    private async fetchSidebar(baseUrl: string, type: string, csrfToken: string): Promise<CheerioAPI> {
        const request = App.createRequest({
            url: `${baseUrl}/includes/sidebar.php`,
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'X-Requested-With': 'XMLHttpRequest',
                'Origin': baseUrl,
                ...(csrfToken ? { 'X-CSRF-TOKEN': csrfToken } : {}),
            },
            data: `type=${encodeURIComponent(type)}`,
        });
        const response = await this.requestManager.schedule(request, 1);
        return this.cheerio.load(response.data as string);
    }

    async getHomePageSections(sectionCallback: (section: HomeSection) => void): Promise<void> {
        const baseUrl = await this.getBaseUrl();

        const sections = [
            { id: 'latest', title: 'Latest', url: `${baseUrl}/`, more: true },
            { id: 'popular', title: 'Popular Doujinshi', url: `${baseUrl}/category/doujinshi/popular/`, more: true },
            { id: 'weekly_top_rated', title: 'Weekly Featured: Top Rated', url: `${baseUrl}/`, more: false },
            { id: 'weekly_most_fapped', title: 'Weekly Featured: Most Fapped', url: 'sidebar:top_fapped', more: false },
            { id: 'weekly_top_faved', title: 'Weekly Featured: Top Faved', url: 'sidebar:top_faved', more: false },
            { id: 'private1', title: 'Private Section 1', url: `${baseUrl}/tag/anal/popular/`, more: true },
            { id: 'private2', title: 'Private Section 2', url: `${baseUrl}/tag/anal/`, more: true },
            ...this.popularParodies.map((p) => ({
                id: `parody_${p.slug}`,
                title: p.title,
                url: `${baseUrl}/parody/${p.slug}/popular/`,
                more: true,
            })),
        ];

        const sectionObjs = sections.map((sec) => {
            const obj = App.createHomeSection({
                id: sec.id,
                title: sec.title,
                containsMoreItems: sec.more,
                type: HomeSectionType.singleRowNormal,
            });
            sectionCallback(obj);
            return obj;
        });

        let $home: CheerioAPI | null = null;
        let csrfToken = '';

        for (let i = 0; i < sections.length; i++) {
            const sec = sections[i];
            try {
                if (sec.id === 'latest' || sec.id === 'weekly_top_rated') {
                    if (!$home) {
                        $home = await this.fetchHtml(`${baseUrl}/`);
                        csrfToken = $home('meta[name="csrf-token"]').attr('content') ?? '';
                    }
                    sectionObjs[i].items = sec.id === 'latest'
                        ? this.parser.parseGalleryList($home, baseUrl).items
                        : this.parser.parseSidebarList($home, baseUrl, '#middle_sidebar a[href*="/gallery/"]');
                } else if (sec.url.startsWith('sidebar:')) {
                    if (!$home) {
                        $home = await this.fetchHtml(`${baseUrl}/`);
                        csrfToken = $home('meta[name="csrf-token"]').attr('content') ?? '';
                    }
                    const sidebarType = sec.url.slice('sidebar:'.length);
                    const $side = await this.fetchSidebar(baseUrl, sidebarType, csrfToken);
                    sectionObjs[i].items = this.parser.parseSidebarList($side, baseUrl);
                } else {
                    const $ = await this.fetchHtml(sec.url);
                    sectionObjs[i].items = this.parser.parseGalleryList($, baseUrl).items;
                }
                sectionCallback(sectionObjs[i]);
            } catch {
                // Keep empty on failure
            }
        }
    }

    async getViewMoreItems(homepageSectionId: string, metadata: any): Promise<PagedResults> {
        const baseUrl = await this.getBaseUrl();
        const page: number = metadata?.page ?? 1;
        const pagePath = page > 1 ? `pag/${page}/` : '';

        let url = `${baseUrl}/${pagePath}`;
        if (homepageSectionId === 'private1') {
            url = `${baseUrl}/tag/anal/popular/${pagePath}`;
        } else if (homepageSectionId === 'private2') {
            url = `${baseUrl}/tag/anal/${pagePath}`;
        } else if (homepageSectionId === 'popular') {
            url = `${baseUrl}/category/doujinshi/popular/${pagePath}`;
        } else if (homepageSectionId.startsWith('parody_')) {
            const slug = homepageSectionId.slice('parody_'.length);
            url = `${baseUrl}/parody/${slug}/popular/${pagePath}`;
        }

        const $ = await this.fetchHtml(url);
        const { items, hasNextPage } = this.parser.parseGalleryList($, baseUrl);

        return App.createPagedResults({
            results: items,
            metadata: hasNextPage && items.length > 0 ? { page: page + 1 } : undefined,
        });
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = await this.getBaseUrl();
        const $ = await this.fetchHtml(`${baseUrl}/gallery/${mangaId}/`);
        return this.parser.parseMangaDetails($, mangaId, baseUrl);
    }

    async getChapters(mangaId: string): Promise<Chapter[]> {
        const baseUrl = await this.getBaseUrl();
        const $ = await this.fetchHtml(`${baseUrl}/gallery/${mangaId}/`);
        return this.parser.parseChapters($, mangaId);
    }

    async getChapterDetails(mangaId: string, chapterId: string): Promise<ChapterDetails> {
        const baseUrl = await this.getBaseUrl();
        const $ = await this.fetchHtml(`${baseUrl}/gallery/${mangaId}/`);
        const pages = this.parser.parseChapterPages($, baseUrl);

        if (pages.length === 0) {
            throw new Error(`No pages found for gallery ${mangaId}`);
        }

        return App.createChapterDetails({
            id: chapterId,
            mangaId,
            pages,
        });
    }

    async getSearchResults(query: SearchRequest, metadata: any): Promise<PagedResults> {
        const baseUrl = await this.getBaseUrl();
        const page: number = metadata?.page ?? 1;
        const keyword = (query.title ?? '').trim();
        const selectedTag = query.includedTags?.[0];

        let url: string;
        if (keyword) {
            url = `${baseUrl}/search/?q=${encodeURIComponent(keyword)}&page=${page}`;
        } else if (selectedTag) {
            const parts = selectedTag.id.split(':');
            const type = parts.length > 1 ? parts[0] : 'tag';
            const slug = parts.length > 1 ? parts[1] : selectedTag.id;
            const pagePath = page > 1 ? `pag/${page}/` : '';
            url = `${baseUrl}/${type}/${encodeURIComponent(slug)}/${pagePath}`;
        } else {
            const pagePath = page > 1 ? `pag/${page}/` : '';
            url = `${baseUrl}/${pagePath}`;
        }

        const $ = await this.fetchHtml(url);
        const { items, hasNextPage } = this.parser.parseGalleryList($, baseUrl);

        return App.createPagedResults({
            results: items,
            metadata: hasNextPage && items.length > 0 ? { page: page + 1 } : undefined,
        });
    }

    async getSearchTags(): Promise<TagSection[]> {
        try {
            const baseUrl = await this.getBaseUrl();
            const $ = await this.fetchHtml(`${baseUrl}/tags/`);
            return this.parser.parseSearchTags($);
        } catch {
            return [];
        }
    }
}
