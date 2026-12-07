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
import { HentaiFoxTopParser } from './HentaiFoxTopParser';
import {
    DEFAULT_BASE_URL,
    domainSettings,
    getDomain,
    resetSettings,
} from './HentaiFoxTopSetting';

export const HentaiFoxTopInfo: SourceInfo = {
    version: '1.0.0',
    name: 'HentaiFoxTop',
    icon: 'icon.png',
    author: 'Dutch25',
    authorWebsite: 'https://github.com/Dutch25',
    description: 'Extension for hentaifox.top - Hentai Manga & Doujinshi',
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

export class HentaiFoxTop extends Source {
    stateManager = App.createSourceStateManager();
    parser = new HentaiFoxTopParser();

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
            header: 'Cài đặt nguồn HentaiFoxTop',
            isHidden: false,
            rows: async () => [
                domainSettings(this.stateManager),
                resetSettings(this.stateManager),
            ],
        });
    }

    override getMangaShareUrl(mangaId: string): string {
        return `${DEFAULT_BASE_URL}/g/${mangaId}`;
    }

    private async fetchHtml(url: string): Promise<CheerioAPI> {
        const request = App.createRequest({ url, method: 'GET' });
        const response = await this.requestManager.schedule(request, 1);
        return this.cheerio.load(response.data as string);
    }

    async getHomePageSections(sectionCallback: (section: HomeSection) => void): Promise<void> {
        const baseUrl = await this.getBaseUrl();

        const sections = [
            { id: 'private1', title: 'Private Section 1 (Anal Popular)', url: `${baseUrl}/tag/anal?sort=popular` },
            { id: 'private2', title: 'Private Section 2 (Anal Latest)', url: `${baseUrl}/tag/anal` },
            { id: 'popular', title: 'Popular', url: `${baseUrl}/?sort=popular` },
            { id: 'latest', title: 'Latest', url: `${baseUrl}/` },
        ];

        const sectionObjs = sections.map((sec) => {
            const obj = App.createHomeSection({
                id: sec.id,
                title: sec.title,
                containsMoreItems: true,
                type: HomeSectionType.singleRowNormal,
            });
            sectionCallback(obj);
            return obj;
        });

        for (let i = 0; i < sections.length; i++) {
            try {
                const $ = await this.fetchHtml(sections[i].url);
                sectionObjs[i].items = this.parser.parseGalleryList($, baseUrl).items;
                sectionCallback(sectionObjs[i]);
            } catch {
                // Keep empty on failure
            }
        }
    }

    async getViewMoreItems(homepageSectionId: string, metadata: any): Promise<PagedResults> {
        const baseUrl = await this.getBaseUrl();
        const page: number = metadata?.page ?? 1;

        let url = `${baseUrl}/?page=${page}`;
        if (homepageSectionId === 'private1') {
            url = `${baseUrl}/tag/anal?sort=popular&page=${page}`;
        } else if (homepageSectionId === 'private2') {
            url = `${baseUrl}/tag/anal?page=${page}`;
        } else if (homepageSectionId === 'popular') {
            url = `${baseUrl}/?sort=popular&page=${page}`;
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
        const $ = await this.fetchHtml(`${baseUrl}/g/${mangaId}`);
        return this.parser.parseMangaDetails($, mangaId, baseUrl);
    }

    async getChapters(mangaId: string): Promise<Chapter[]> {
        const baseUrl = await this.getBaseUrl();
        const $ = await this.fetchHtml(`${baseUrl}/g/${mangaId}`);
        return this.parser.parseChapters($, mangaId);
    }

    async getChapterDetails(mangaId: string, chapterId: string): Promise<ChapterDetails> {
        const baseUrl = await this.getBaseUrl();
        const $ = await this.fetchHtml(`${baseUrl}/g/${mangaId}`);
        const pages = this.parser.parseChapterPages($, mangaId, baseUrl);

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
            url = `${baseUrl}/search?key=${encodeURIComponent(keyword)}&page=${page}`;
        } else if (selectedTag) {
            const parts = selectedTag.id.split(':');
            const type = parts.length > 1 ? parts[0] : 'tag';
            const slug = parts.length > 1 ? parts[1] : selectedTag.id;
            url = `${baseUrl}/${type}/${encodeURIComponent(slug)}?page=${page}`;
        } else {
            url = `${baseUrl}/?page=${page}`;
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
            const $ = await this.fetchHtml(`${baseUrl}/tags`);
            return this.parser.parseSearchTags($);
        } catch {
            return [];
        }
    }
}
