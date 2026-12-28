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
} from '@paperback/types/lib/compat/0.8';
import type { CheerioAPI } from 'cheerio';
import { BaoTangTruyenParser } from './BaoTangTruyenParser';
import {
    DEFAULT_BASE_URL,
    domainSettings,
    getDomain,
    resetSettings,
} from './BaoTangTruyenSetting';

export const BaoTangTruyenInfo: SourceInfo = {
    version: '1.0.4',
    name: 'BaoTangTruyen',
    icon: 'icon.png',
    author: 'Dutch25',
    authorWebsite: 'https://github.com/Dutch25',
    description: 'Extension đọc truyện tranh Manga, Manhwa, Manhua, Comic từ baotangtruyen.vip',
    contentRating: ContentRating.MATURE,
    websiteBaseURL: DEFAULT_BASE_URL,
    sourceTags: [
        { text: "Vietnamese", type: BadgeColor.BLUE },
        { text: "Manga", type: BadgeColor.GREEN },
        { text: "Manhwa", type: BadgeColor.GREEN },
        { text: "Manhua", type: BadgeColor.GREEN },
        { text: "Comics", type: BadgeColor.GREEN },
    ],
    intents:
        SourceIntents.MANGA_CHAPTERS |
        SourceIntents.HOMEPAGE_SECTIONS |
        SourceIntents.SETTINGS_UI,
};

export class BaoTangTruyen extends Source {
    stateManager = App.createSourceStateManager();
    parser = new BaoTangTruyenParser();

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
            header: 'Cài đặt nguồn BaoTangTruyen',
            isHidden: false,
            rows: async () => [
                domainSettings(this.stateManager),
                resetSettings(this.stateManager),
            ],
        });
    }

    override getMangaShareUrl(mangaId: string): string {
        return `${DEFAULT_BASE_URL}/truyen-tranh/${mangaId}`;
    }

    private async fetchHtml(url: string): Promise<CheerioAPI> {
        const request = App.createRequest({ url, method: 'GET' });
        const response = await this.requestManager.schedule(request, 1);
        return this.cheerio.load(response.data as string);
    }

    async getHomePageSections(sectionCallback: (section: HomeSection) => void): Promise<void> {
        const baseUrl = await this.getBaseUrl();

        const sections = [
            { id: 'featured', title: 'Truyện Đề Cử', url: `${baseUrl}/`, more: false, type: HomeSectionType.featured },
            { id: 'latest', title: 'Mới Cập Nhật', url: `${baseUrl}/`, more: true, type: HomeSectionType.singleRowNormal },
            { id: 'hot', title: 'Truyện Hot', url: `${baseUrl}/truyen-hot`, more: true, type: HomeSectionType.singleRowNormal },
            { id: 'manhwa', title: 'Manhwa', url: `${baseUrl}/tim-truyen/manhwa`, more: true, type: HomeSectionType.singleRowNormal },
            { id: 'manhua', title: 'Manhua', url: `${baseUrl}/tim-truyen/manhua`, more: true, type: HomeSectionType.singleRowNormal },
            { id: 'manga', title: 'Manga', url: `${baseUrl}/tim-truyen/manga`, more: true, type: HomeSectionType.singleRowNormal },
            { id: 'comic', title: 'Comic', url: `${baseUrl}/tim-truyen/comic`, more: true, type: HomeSectionType.singleRowNormal },
        ];

        const sectionObjs = sections.map((sec) => {
            const obj = App.createHomeSection({
                id: sec.id,
                title: sec.title,
                containsMoreItems: sec.more,
                type: sec.type,
            });
            sectionCallback(obj);
            return obj;
        });

        let $home: CheerioAPI | null = null;
        for (let i = 0; i < sections.length; i++) {
            const sec = sections[i];
            try {
                let $: CheerioAPI;
                if (sec.url === `${baseUrl}/`) {
                    if (!$home) $home = await this.fetchHtml(sec.url);
                    $ = $home;
                } else {
                    $ = await this.fetchHtml(sec.url);
                }

                sectionObjs[i].items = sec.id === 'featured'
                    ? this.parser.parseFeatured($, baseUrl)
                    : this.parser.parseMangaList($, baseUrl);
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
        if (homepageSectionId === 'hot') {
            url = `${baseUrl}/truyen-hot?page=${page}`;
        } else if (['manhwa', 'manhua', 'manga', 'comic'].includes(homepageSectionId)) {
            url = `${baseUrl}/tim-truyen/${homepageSectionId}?page=${page}`;
        }

        const $ = await this.fetchHtml(url);
        const results = this.parser.parseMangaList($, baseUrl);
        const isLast = results.length === 0 || this.parser.isLastPage($);

        return App.createPagedResults({
            results,
            metadata: isLast ? undefined : { page: page + 1 },
        });
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = await this.getBaseUrl();
        const $ = await this.fetchHtml(`${baseUrl}/truyen-tranh/${mangaId}`);
        return this.parser.parseMangaDetails($, mangaId, baseUrl);
    }

    async getChapters(mangaId: string): Promise<Chapter[]> {
        const baseUrl = await this.getBaseUrl();
        const $ = await this.fetchHtml(`${baseUrl}/truyen-tranh/${mangaId}`);
        return this.parser.parseChapters($, mangaId);
    }

    async getChapterDetails(mangaId: string, chapterId: string): Promise<ChapterDetails> {
        const baseUrl = await this.getBaseUrl();
        const $ = await this.fetchHtml(`${baseUrl}/truyen-tranh/${mangaId}/${chapterId}`);
        const pages = this.parser.parseChapterDetails($, baseUrl);

        if (pages.length === 0) {
            throw new Error(`No pages found for ${mangaId}/${chapterId}`);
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
            url = `${baseUrl}/tim-truyen?keyword=${encodeURIComponent(keyword)}&page=${page}`;
        } else if (selectedTag) {
            url = `${baseUrl}/tim-truyen/${selectedTag.id}?page=${page}`;
        } else {
            url = `${baseUrl}/tim-truyen?page=${page}`;
        }

        const $ = await this.fetchHtml(url);
        const results = this.parser.parseMangaList($, baseUrl);
        const isLast = results.length === 0 || this.parser.isLastPage($);

        return App.createPagedResults({
            results,
            metadata: isLast ? undefined : { page: page + 1 },
        });
    }

    async getSearchTags(): Promise<TagSection[]> {
        try {
            const baseUrl = await this.getBaseUrl();
            const $ = await this.fetchHtml(`${baseUrl}/tim-truyen`);
            return this.parser.parseSearchTags($);
        } catch {
            return [];
        }
    }
}
