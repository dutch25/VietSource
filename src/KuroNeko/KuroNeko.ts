import {
    BadgeColor,
    Chapter,
    ChapterDetails,
    ChapterProviding,
    ContentRating,
    DUISection,
    HomePageSectionsProviding,
    HomeSection,
    HomeSectionType,
    MangaProviding,
    PagedResults,
    Request,
    Response,
    SearchRequest,
    SearchResultsProviding,
    SourceInfo,
    SourceIntents,
    SourceManga,
    TagSection,
} from '@paperback/types/lib/compat/0.8';

import type { CheerioAPI } from 'cheerio';

import { Parser } from './KuroNekoParser';
import {
    DEFAULT_BASE_URL,
    domainSettings,
    getDomain,
    resetSettings,
} from './KuroNekoSetting';

const PRIVATE_SECTION_QUERY = 'tim-kiem?sort=-updated_at&filter%5Bstatus%5D=2,1&filter%5Baccept_genres%5D=6&filter%5Breject_genres%5D=157,168';

export const KuroNekoInfo: SourceInfo = {
    version: '1.0.4',
    name: 'KuroNeko',
    icon: 'icon.png',
    author: 'Dutch25',
    authorWebsite: 'https://github.com/dutch25',
    description: 'Extension that pulls manga from Kuro Neko (mimihentai.net)',
    websiteBaseURL: DEFAULT_BASE_URL,
    contentRating: ContentRating.ADULT,
    sourceTags: [
        {
            text: 'Adult',
            type: BadgeColor.RED,
        },
        {
            text: '18+',
            type: BadgeColor.YELLOW,
        },
    ],
    intents:
        SourceIntents.MANGA_CHAPTERS |
        SourceIntents.HOMEPAGE_SECTIONS |
        SourceIntents.SETTINGS_UI |
        SourceIntents.CLOUDFLARE_BYPASS_REQUIRED,
};

export class KuroNeko implements ChapterProviding, MangaProviding, SearchResultsProviding, HomePageSectionsProviding {
    constructor(private cheerio: CheerioAPI) {}

    stateManager = App.createSourceStateManager();
    parser = new Parser();

    private async getBaseUrl(): Promise<string> {
        return await getDomain(this.stateManager);
    }

    readonly requestManager = App.createRequestManager({
        requestsPerSecond: 3,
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

    async getSourceMenu(): Promise<DUISection> {
        return App.createDUISection({
            id: 'main',
            header: 'Cài đặt nguồn KuroNeko',
            isHidden: false,
            rows: async () => [
                domainSettings(this.stateManager),
                resetSettings(this.stateManager),
            ],
        });
    }

    private async fetchHTML(url: string): Promise<CheerioAPI> {
        const request = App.createRequest({
            url,
            method: 'GET',
        });
        const response = await this.requestManager.schedule(request, 1);
        this.CloudFlareError(response.status);
        if (!response.data) {
            throw new Error(`Empty response (HTTP ${response.status}) from ${url}`);
        }
        return this.cheerio.load(response.data as string);
    }

    getMangaShareUrl(mangaId: string): string {
        return `${DEFAULT_BASE_URL}/truyen/${mangaId}`;
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = await this.getBaseUrl();
        const $ = await this.fetchHTML(`${baseUrl}/truyen/${mangaId}`);
        return this.parser.parseMangaDetails($, mangaId, baseUrl);
    }

    async getChapters(mangaId: string): Promise<Chapter[]> {
        const baseUrl = await this.getBaseUrl();
        const $ = await this.fetchHTML(`${baseUrl}/truyen/${mangaId}`);
        return this.parser.parseChapters($, mangaId);
    }

    async getChapterDetails(mangaId: string, chapterId: string): Promise<ChapterDetails> {
        const baseUrl = await this.getBaseUrl();
        const $ = await this.fetchHTML(`${baseUrl}/truyen/${mangaId}/${chapterId}`);
        const pages = this.parser.parseChapterDetails($, baseUrl);
        return App.createChapterDetails({
            id: chapterId,
            mangaId,
            pages,
        });
    }

    async getSearchResults(query: SearchRequest, metadata: any): Promise<PagedResults> {
        const baseUrl = await this.getBaseUrl();
        const page = metadata?.page ? Number(metadata.page) : 1;

        const included = query.includedTags?.map(t => t.id) ?? [];
        const excluded = query.excludedTags?.map(t => t.id) ?? [];

        const numericIncluded = included.filter(id => /^\d+$/.test(id));
        const slugIncluded = included.filter(id => !/^\d+$/.test(id));

        let url: string;
        if (!query.title && numericIncluded.length === 0 && excluded.length === 0 && slugIncluded.length > 0) {
            url = `${baseUrl}/the-loai/${encodeURIComponent(slugIncluded[0])}?page=${page}`;
        } else {
            const params: string[] = ['sort=-updated_at', `page=${page}`];
            if (query.title) {
                params.push(`keyword=${encodeURIComponent(query.title)}`);
            }
            if (numericIncluded.length > 0) {
                params.push(`filter%5Baccept_genres%5D=${numericIncluded.join(',')}`);
            }
            if (excluded.length > 0) {
                params.push(`filter%5Breject_genres%5D=${excluded.join(',')}`);
            }
            url = `${baseUrl}/tim-kiem?${params.join('&')}`;
        }

        const $ = await this.fetchHTML(url);
        const results = this.parser.parseMangaCards($, baseUrl);
        const nextMeta = this.parser.hasNextPage($, page) ? { page: page + 1 } : undefined;

        return App.createPagedResults({
            results,
            metadata: nextMeta,
        });
    }

    async getHomePageSections(sectionCallback: (section: HomeSection) => void): Promise<void> {
        const baseUrl = await this.getBaseUrl();
        const sections: HomeSection[] = [
            App.createHomeSection({ id: 'top', title: 'Top Nổi Bật', containsMoreItems: false, type: HomeSectionType.singleRowNormal }),
            App.createHomeSection({ id: 'latest', title: 'Mới Cập Nhật', containsMoreItems: true, type: HomeSectionType.singleRowNormal }),
            App.createHomeSection({ id: 'popular', title: 'Xem Nhiều Nhất', containsMoreItems: true, type: HomeSectionType.singleRowNormal }),
            App.createHomeSection({ id: 'newest', title: 'Truyện Mới Nhất', containsMoreItems: true, type: HomeSectionType.singleRowNormal }),
            App.createHomeSection({ id: 'private', title: 'Private Section', containsMoreItems: true, type: HomeSectionType.singleRowNormal }),
        ];

        for (const section of sections) {
            sectionCallback(section);
        }

        const $home = await this.fetchHTML(`${baseUrl}/`);
        sections[0].items = this.parser.parseCarousel($home, baseUrl);
        sectionCallback(sections[0]);

        sections[1].items = this.parser.parseMangaCards($home, baseUrl);
        sectionCallback(sections[1]);

        const $popular = await this.fetchHTML(`${baseUrl}/tim-kiem?sort=-views&page=1`);
        sections[2].items = this.parser.parseMangaCards($popular, baseUrl);
        sectionCallback(sections[2]);

        const $newest = await this.fetchHTML(`${baseUrl}/tim-kiem?sort=-created_at&page=1`);
        sections[3].items = this.parser.parseMangaCards($newest, baseUrl);
        sectionCallback(sections[3]);

        const $private = await this.fetchHTML(`${baseUrl}/${PRIVATE_SECTION_QUERY}&page=1`);
        sections[4].items = this.parser.parseMangaCards($private, baseUrl);
        sectionCallback(sections[4]);
    }

    async getViewMoreItems(homepageSectionId: string, metadata: any): Promise<PagedResults> {
        const baseUrl = await this.getBaseUrl();
        const page = metadata?.page ? Number(metadata.page) : 1;

        let url: string;
        switch (homepageSectionId) {
            case 'latest':
                url = `${baseUrl}/danh-sach?page=${page}`;
                break;
            case 'popular':
                url = `${baseUrl}/tim-kiem?sort=-views&page=${page}`;
                break;
            case 'newest':
                url = `${baseUrl}/tim-kiem?sort=-created_at&page=${page}`;
                break;
            case 'private':
                url = `${baseUrl}/${PRIVATE_SECTION_QUERY}&page=${page}`;
                break;
            default:
                throw new Error(`Invalid section ID: ${homepageSectionId}`);
        }

        const $ = await this.fetchHTML(url);
        const results = this.parser.parseMangaCards($, baseUrl);
        const nextMeta = this.parser.hasNextPage($, page) ? { page: page + 1 } : undefined;

        return App.createPagedResults({
            results,
            metadata: nextMeta,
        });
    }

    async getSearchTags(): Promise<TagSection[]> {
        try {
            const baseUrl = await this.getBaseUrl();
            const $ = await this.fetchHTML(`${baseUrl}/tim-kiem`);
            return this.parser.parseTags($);
        } catch {
            return [];
        }
    }

    CloudFlareError(status: number): void {
        if (status === 503 || status === 403) {
            throw new Error(`CLOUDFLARE BYPASS ERROR:\nPlease go to home page ${KuroNekoInfo.name} source and press the cloud icon.`);
        }
    }

    async getCloudflareBypassRequestAsync(): Promise<Request> {
        const baseUrl = await this.getBaseUrl();
        return App.createRequest({
            url: `${baseUrl}/`,
            method: 'GET',
            headers: {
                'referer': `${baseUrl}/`,
                'origin': baseUrl,
                'user-agent': await this.requestManager.getDefaultUserAgent(),
            },
        });
    }
}
