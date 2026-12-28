import {
    TagSection,
    SourceManga,
    Chapter,
    ChapterDetails,
    HomeSection,
    HomeSectionType,
    SearchRequest,
    PagedResults,
    Request,
    Response,
    ChapterProviding,
    MangaProviding,
    SearchResultsProviding,
    HomePageSectionsProviding,
    SourceInfo,
    ContentRating,
    SourceIntents,
    BadgeColor,
    DUISection,
} from '@paperback/types/lib/compat/0.8';

import type { CheerioAPI } from 'cheerio';

import { Parser } from './GocTruyenTranhParser';
import {
    DEFAULT_BASE_URL,
    domainSettings,
    getDomain,
    resetSettings,
} from './GocTruyenTranhSetting';

const Auth = 'Bearer eyJhbGciOiJIUzUxMiJ9.eyJzdWIiOiJqbmkgcHJhdHR2b25kYSIsImNvbWljSWRzIjpbXSwicm9sZUlkIjpudWxsLCJncm91cElkIjpudWxsLCJhZG1pbiI6ZmFsc2UsInJhbmsiOjAsInBlcm1pc3Npb24iOltdLCJpZCI6IjAwMDExNjg0MzkiLCJ0ZWFtIjpmYWxzZSwiaWF0IjoxNzY3ODAzNDc4LCJlbWFpbCI6Im51bGwifQ.eWFypaV4dDZ_R5J9Gf0HqkbLaQDWCVwuja4yJJafl6KmPgaRk9TRHHX-0X94rP6xQtpeZRS25RNjOT0RpIdffg';

export const GocTruyenTranhInfo: SourceInfo = {
    version: '1.2.23',
    name: 'GocTruyenTranh',
    icon: 'icon.png',
    author: 'AlanNois',
    authorWebsite: 'https://github.com/AlanNois/',
    description: 'Extension that pulls manga from GocTruyenTranh',
    websiteBaseURL: `${DEFAULT_BASE_URL}/`,
    contentRating: ContentRating.EVERYONE,
    sourceTags: [
        { text: "Vietnamese", type: BadgeColor.BLUE },
        {
            text: 'Recommended',
            type: BadgeColor.BLUE
        },
    ],
    intents:
        SourceIntents.MANGA_CHAPTERS |
        SourceIntents.HOMEPAGE_SECTIONS |
        SourceIntents.SETTINGS_UI |
        SourceIntents.CLOUDFLARE_BYPASS_REQUIRED
};

export class GocTruyenTranh implements SearchResultsProviding, MangaProviding, ChapterProviding, HomePageSectionsProviding {

    constructor(private cheerio: CheerioAPI) { }

    stateManager = App.createSourceStateManager();
    parser = new Parser();

    private async getBaseUrl(): Promise<string> {
        return await getDomain(this.stateManager);
    }

    readonly requestManager = App.createRequestManager({
        requestsPerSecond: 4,
        requestTimeout: 50000,
        interceptor: {
            interceptRequest: async (request: Request): Promise<Request> => {
                const domain = await this.getBaseUrl();
                const hasReferer = Boolean(request.headers?.['referer'] || request.headers?.['Referer']);
                request.headers = {
                    ...(request.headers ?? {}),
                    ...(hasReferer ? {} : { 'referer': domain }),
                    'user-agent': await this.requestManager.getDefaultUserAgent(),
                };
                return request;
            },
            interceptResponse: async (response: Response): Promise<Response> => {
                return response;
            }
        }
    });

    async getSourceMenu(): Promise<DUISection> {
        return App.createDUISection({
            id: 'main',
            header: 'Cài đặt nguồn GocTruyenTranh',
            isHidden: false,
            rows: async () => [
                domainSettings(this.stateManager),
                resetSettings(this.stateManager),
            ],
        });
    }

    private cleanMangaId(mangaId: string): { nameEn: string; comicId: string } {
        const cleaned = mangaId.replace(/^https?:\/\/[^/]+\/truyen\//i, '');
        const [nameEn = '', comicId = ''] = cleaned.split('::');
        return { nameEn, comicId };
    }

    getMangaShareUrl(mangaId: string): string {
        const { nameEn } = this.cleanMangaId(mangaId);
        return `${DEFAULT_BASE_URL}/truyen/${nameEn}`;
    }

    private async DOMHTML(url: string, domain: string): Promise<CheerioAPI> {
        const request = App.createRequest({
            url,
            method: 'GET',
            headers: {
                'referer': domain,
            }
        });
        const response = await this.requestManager.schedule(request, 1);
        this.CloudFlareError(response.status);
        return this.cheerio.load(response.data as string);
    }

    private async callAPI(url: string, domain: string, xToken: string = ''): Promise<any> {
        const headers: Record<string, string> = {
            'referer': domain,
        };
        if (xToken) {
            headers['x-token'] = xToken;
        }
        const request = App.createRequest({
            url,
            method: 'GET',
            headers,
        });
        const response = await this.requestManager.schedule(request, 1);
        this.CloudFlareError(response.status);
        return JSON.parse(response.data as string);
    }

    async getXToken(url: string, domain: string): Promise<string> {
        const request = App.createRequest({
            url,
            method: 'GET',
            headers: {
                'referer': domain,
                'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7'
            }
        });
        const response = await this.requestManager.schedule(request, 2);
        this.CloudFlareError(response.status);
        const rawCookie = response.headers?.['set-cookie'] ?? response.headers?.['Set-Cookie'];
        if (Array.isArray(rawCookie)) {
            return rawCookie.join('; ');
        }
        return typeof rawCookie === 'string' ? rawCookie : '';
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const domain = await this.getBaseUrl();
        const { nameEn } = this.cleanMangaId(mangaId);
        const $ = await this.DOMHTML(`${domain}truyen/${nameEn}`, domain);
        return this.parser.parseMangaDetails($, mangaId, domain);
    }

    async getChapters(mangaId: string): Promise<Chapter[]> {
        const domain = await this.getBaseUrl();
        const { nameEn, comicId } = this.cleanMangaId(mangaId);
        let xToken = '';
        try {
            xToken = await this.getXToken(`${domain}truyen/${nameEn}`, domain);
        } catch {
            // Continue without xToken if cookie header is absent
        }
        const json = await this.callAPI(`${domain}api/comic/${comicId}/chapter?offset=0&limit=-1`, domain, xToken);
        return this.parser.parseChapterList(json);
    }

    async getChapterDetails(mangaId: string, chapterId: string): Promise<ChapterDetails> {
        const domain = await this.getBaseUrl();
        const { nameEn, comicId: mangaNumber } = this.cleanMangaId(mangaId);
        const chapMatch = chapterId.match(/chuong-([\d.]+)/i);
        const chapterNumber = chapMatch ? chapMatch[1] : (chapterId.split('-').pop() ?? chapterId);

        const comicId = `comicId=${mangaNumber}&chapterNumber=${chapterNumber}&nameEn=${nameEn}`;
        const width = `width=414&name=false|${nameEn}&number=${chapterNumber}&direct=false`;
        const chapterReferer = `${domain}truyen/${nameEn}/chuong-${chapterNumber}`;

        try {
            await this.requestManager.schedule(App.createRequest({
                url: `${domain}api/chapter/reportFixed`,
                method: 'POST',
                headers: {
                    'referer': chapterReferer,
                    'authorization': Auth,
                    'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
                    'x-requested-with': 'XMLHttpRequest',
                    'sec-fetch-site': 'same-origin',
                    'sec-fetch-mode': 'cors',
                    'sec-fetch-dest': 'empty',
                    'accept': 'application/json, text/javascript, */*; q=0.01'
                },
                data: 'localSessionId='
            }), 1);
        } catch {
            // Non-critical tracking
        }

        try {
            await this.requestManager.schedule(App.createRequest({
                url: `${domain}api/user/getCountReminder`,
                method: 'GET',
                headers: {
                    'referer': chapterReferer,
                    'authorization': Auth,
                    'x-requested-with': 'XMLHttpRequest',
                    'sec-fetch-site': 'same-origin',
                    'sec-fetch-mode': 'cors',
                    'sec-fetch-dest': 'empty'
                }
            }), 1);
        } catch {
            // Non-critical tracking
        }

        try {
            await this.requestManager.schedule(App.createRequest({
                url: `${domain}api/user/tracking`,
                method: 'POST',
                headers: {
                    'referer': chapterReferer,
                    'authorization': Auth,
                    'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
                    'x-requested-with': 'XMLHttpRequest',
                    'sec-fetch-site': 'same-origin',
                    'sec-fetch-mode': 'cors',
                    'sec-fetch-dest': 'empty',
                    'accept': 'application/json, text/javascript, */*; q=0.01'
                },
                data: width
            }), 1);
        } catch {
            // Non-critical tracking
        }

        let xToken = '';
        try {
            xToken = await this.getXToken(`${domain}truyen/${nameEn}`, domain);
        } catch {
            // Continue without xToken
        }

        const headers: Record<string, string> = {
            'referer': chapterReferer,
            'authorization': Auth,
            'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'x-requested-with': 'XMLHttpRequest',
            'sec-fetch-site': 'same-origin',
            'sec-fetch-mode': 'cors',
            'sec-fetch-dest': 'empty',
            'accept': 'application/json, text/javascript, */*; q=0.01',
        };
        if (xToken) {
            headers['cookie'] = xToken;
        }

        const response = await this.requestManager.schedule(App.createRequest({
            url: `${domain}api/chapter/loadAll`,
            method: 'POST',
            headers,
            data: comicId
        }), 1);
        this.CloudFlareError(response.status);
        const json = JSON.parse(response.data as string);
        const pages = this.parser.parseChapterDetails(json, null, domain);

        return App.createChapterDetails({
            id: chapterId,
            mangaId,
            pages,
        });
    }

    async getSearchResults(query: SearchRequest, metadata: any): Promise<PagedResults> {
        const domain = await this.getBaseUrl();
        const page = metadata?.page ?? 0;

        const tags = query.includedTags?.map(tag => tag.id) ?? [];
        const url = query.title
            ? encodeURI(`${domain}api/comic/search?name=${query.title}`)
            : `${domain}api/comic/search/category?p=${page}&value=${tags[0]}`;
        const json = await this.callAPI(url, domain);
        const tiles = this.parser.parseSearchResults(json, domain);

        metadata = query.title ? undefined : { page: page + 1 };

        return App.createPagedResults({
            results: tiles,
            metadata
        });
    }

    async getHomePageSections(sectionCallback: (section: HomeSection) => void): Promise<void> {
        const domain = await this.getBaseUrl();
        const sections: HomeSection[] = [
            App.createHomeSection({ id: 'hot', title: 'TRUYỆN HOT NHẤT', containsMoreItems: true, type: HomeSectionType.singleRowNormal }),
            App.createHomeSection({ id: 'new_added', title: 'TRUYỆN MỚI', containsMoreItems: true, type: HomeSectionType.singleRowNormal }),
            App.createHomeSection({ id: 'new_updated', title: 'TRUYỆN CẬP NHẬT GẦN ĐÂY', containsMoreItems: true, type: HomeSectionType.singleRowNormal })
        ];

        for (const section of sections) {
            sectionCallback(section);
            let url: string;
            switch (section.id) {
                case 'hot':
                    url = `${domain}api/comic/search/view?p=0`;
                    break;
                case 'new_added':
                    url = `${domain}api/comic/search/new?p=0`;
                    break;
                case 'new_updated':
                    url = `${domain}api/comic/search/recent?p=0`;
                    break;
                default:
                    throw new Error('Invalid home section ID');
            }

            const json = await this.callAPI(url, domain);
            section.items = this.parser.parseViewMoreItems(json, domain).slice(0, 10);
            sectionCallback(section);
        }
    }

    async getViewMoreItems(homepageSectionId: string, metadata: any): Promise<PagedResults> {
        const domain = await this.getBaseUrl();
        const page = metadata?.page ?? 0;
        let url: string;
        switch (homepageSectionId) {
            case 'hot':
                url = `${domain}api/comic/search/view?p=${page}`;
                break;
            case 'new_added':
                url = `${domain}api/comic/search/new?p=${page}`;
                break;
            case 'new_updated':
                url = `${domain}api/comic/search/recent?p=${page}`;
                break;
            default:
                throw new Error('Requested to getViewMoreItems for a section ID which doesn\'t exist');
        }

        const json = await this.callAPI(url, domain);
        const tiles = this.parser.parseViewMoreItems(json, domain);
        metadata = { page: page + 1 };
        return App.createPagedResults({
            results: tiles,
            metadata
        });
    }

    async getSearchTags(): Promise<TagSection[]> {
        const domain = await this.getBaseUrl();
        const url = `${domain}api/category`;
        const json = await this.callAPI(url, domain);
        return this.parser.parseTags(json);
    }

    CloudFlareError(status: number): void {
        if (status == 503 || status == 403) {
            throw new Error(`CLOUDFLARE BYPASS ERROR:\nPlease go to home page ${GocTruyenTranhInfo.name} source and press the cloud icon.`);
        }
    }

    async getCloudflareBypassRequestAsync(): Promise<Request> {
        const domain = await this.getBaseUrl();
        return App.createRequest({
            url: `${domain}trang-chu`,
            method: 'GET',
            headers: {
                'referer': domain,
                'origin': domain.replace(/\/+$/, ''),
                'user-agent': await this.requestManager.getDefaultUserAgent()
            }
        });
    }

}
