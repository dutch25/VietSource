import {
    BadgeColor,
    Chapter,
    ChapterDetails,
    ChapterProviding,
    CloudflareBypassRequestProviding,
    ContentRating,
    DUISection,
    HomePageSectionsProviding,
    HomeSection,
    HomeSectionType,
    MangaProviding,
    PagedResults,
    PartialSourceManga,
    Request,
    Response,
    SearchRequest,
    SearchResultsProviding,
    Source,
    SourceInfo,
    SourceIntents,
    SourceManga,
    Tag,
    TagSection,
} from '@paperback/types/lib/compat/0.8';
import type { CheerioAPI } from 'cheerio';
import {
    decodeHTMLEntity,
    isLastPage,
    normalizeUrl,
    parseSearch,
    parseViewMore,
} from './Doctruyen3QParser';
import {
    DEFAULT_BASE_URL,
    domainSettings,
    getDomain,
    resetSettings,
} from './Doctruyen3QSetting';

export const Doctruyen3QInfo: SourceInfo = {
    version: '1.0.3',
    name: 'Doctruyen3Q',
    icon: 'icon.png',
    author: 'AlanNois',
    authorWebsite: 'https://github.com/AlanNois',
    description: 'Extension that pulls manga from Doctruyen3Q',
    websiteBaseURL: DEFAULT_BASE_URL,
    contentRating: ContentRating.MATURE,
    sourceTags: [
        { text: "Vietnamese", type: BadgeColor.BLUE },
        {
            text: 'Recommended',
            type: BadgeColor.BLUE,
        },
    ],
    intents:
        SourceIntents.MANGA_CHAPTERS |
        SourceIntents.HOMEPAGE_SECTIONS |
        SourceIntents.SETTINGS_UI |
        SourceIntents.CLOUDFLARE_BYPASS_REQUIRED,
};

export class Doctruyen3Q extends Source implements
    ChapterProviding,
    MangaProviding,
    SearchResultsProviding,
    HomePageSectionsProviding,
    CloudflareBypassRequestProviding {

    stateManager = App.createSourceStateManager();

    private async getBaseUrl(): Promise<string> {
        return await getDomain(this.stateManager);
    }

    private resolveUrl(target: string, baseUrl: string): string {
        const trimmed = target.trim();
        if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
            return trimmed.replace(/^https?:\/\/[^/]+/i, baseUrl);
        }
        return `${baseUrl}/${trimmed.replace(/^\/+/, '')}`;
    }

    protected convertTime(timeAgo: string): Date {
        if (!timeAgo) return new Date();
        let time: Date;
        let trimmed = Number((/\d*/.exec(timeAgo) ?? [])[0]);
        trimmed = (trimmed === 0 && timeAgo.includes('a')) ? 1 : trimmed;
        if (timeAgo.includes('giây') || timeAgo.includes('secs')) {
            time = new Date(Date.now() - trimmed * 1000);
        } else if (timeAgo.includes('phút')) {
            time = new Date(Date.now() - trimmed * 60000);
        } else if (timeAgo.includes('giờ')) {
            time = new Date(Date.now() - trimmed * 3600000);
        } else if (timeAgo.includes('ngày')) {
            time = new Date(Date.now() - trimmed * 86400000);
        } else if (timeAgo.includes('tuần')) {
            time = new Date(Date.now() - trimmed * 86400000 * 7);
        } else if (timeAgo.includes('tháng')) {
            time = new Date(Date.now() - trimmed * 86400000 * 7 * 4);
        } else if (timeAgo.includes('năm')) {
            time = new Date(Date.now() - trimmed * 31556952000);
        } else if (timeAgo.includes(':')) {
            const split = timeAgo.split(' ');
            const H = split[0];
            const D = split[1];
            const fixD = String(D).split('/');
            const finalD = `${fixD[1]}/${fixD[0]}/${new Date().getFullYear()}`;
            time = new Date(`${finalD} ${H}`);
        } else {
            const split = timeAgo.split('-');
            time = new Date(`${split[1]}/${split[0]}/${split[2]}`);
        }
        return isNaN(time.getTime()) ? new Date() : time;
    }

    override getMangaShareUrl(mangaId: string): string {
        return this.resolveUrl(mangaId, DEFAULT_BASE_URL);
    }

    override async getSourceMenu(): Promise<DUISection> {
        return App.createDUISection({
            id: 'main',
            header: 'Cài đặt nguồn Doctruyen3Q',
            isHidden: false,
            rows: async () => [
                domainSettings(this.stateManager),
                resetSettings(this.stateManager),
            ],
        });
    }

    requestManager = App.createRequestManager({
        requestsPerSecond: 5,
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

    private checkCloudflare(status: number, body?: string): void {
        if (
            status === 403 ||
            status === 503 ||
            (body && (body.includes('Just a moment...') || body.includes('cf-challenge')))
        ) {
            throw new Error(
                `CLOUDFLARE BYPASS ERROR:\nPlease go to home page ${Doctruyen3QInfo.name} source and press the cloud icon.`
            );
        }
    }

    async getCloudflareBypassRequestAsync(): Promise<Request> {
        const baseUrl = await this.getBaseUrl();
        return App.createRequest({
            url: `${baseUrl}/`,
            method: 'GET',
            headers: {
                'referer': `${baseUrl}/`,
                'user-agent': await this.requestManager.getDefaultUserAgent(),
            },
        });
    }

    private async fetchHTML(url: string): Promise<CheerioAPI> {
        const request = App.createRequest({ url, method: 'GET' });
        const response = await this.requestManager.schedule(request, 1);
        const body = response.data as string;
        this.checkCloudflare(response.status, body);
        return this.cheerio.load(body);
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = await this.getBaseUrl();
        const url = this.resolveUrl(mangaId, baseUrl);
        const $ = await this.fetchHTML(url);

        const tags: Tag[] = [];
        const creator = decodeHTMLEntity($('.info-detail-comic > .author > .detail-info').text()) || 'Đang cập nhật';
        for (const t of $('.info-detail-comic > .category > .detail-info > a').toArray()) {
            const label = decodeHTMLEntity($(t).text());
            const id = $(t).attr('href')?.trim() || label;
            if (label) {
                tags.push(App.createTag({ label, id }));
            }
        }

        const statusText = $('.info-detail-comic > .status > .detail-info > span').text().trim();
        const status = statusText || 'Đang tiến hành';
        const desc = decodeHTMLEntity($('.summary-content > p').text());
        const rawImage = $('.image-info img').attr('data-original')
            || $('.image-info img').attr('src')
            || $('meta[property="og:image"]').attr('content')
            || '';
        const image = normalizeUrl(rawImage, baseUrl);
        const title = decodeHTMLEntity($('.title-manga').first().text())
            || decodeHTMLEntity($('h1').first().text())
            || mangaId;

        return App.createSourceManga({
            id: mangaId,
            mangaInfo: App.createMangaInfo({
                titles: [title],
                image,
                desc,
                author: creator,
                artist: creator,
                status,
                tags: [App.createTagSection({ label: 'Thể loại', tags, id: '0' })],
            }),
        });
    }

    async getChapters(mangaId: string): Promise<Chapter[]> {
        const baseUrl = await this.getBaseUrl();
        const url = this.resolveUrl(mangaId, baseUrl);
        const $ = await this.fetchHTML(url);

        const chapters: Chapter[] = [];
        const rows = $('#list-chapter-dt > nav > ul > li:not(:first-child)').toArray();
        for (let i = 0; i < rows.length; i++) {
            const obj = rows[i];
            const link = $('.chapters > a', obj);
            const id = link.attr('href')?.trim();
            if (!id) continue;

            const name = decodeHTMLEntity(link.text()) || `Chương ${rows.length - i}`;
            const numMatch = name.match(/(\d+(?:\.\d+)?)/);
            const chapNum = numMatch ? parseFloat(numMatch[1]) : (rows.length - i);
            const timeStr = $('div:nth-child(2)', obj).text().trim();

            chapters.push(App.createChapter({
                id,
                chapNum: isNaN(chapNum) ? (rows.length - i) : chapNum,
                name,
                langCode: '🇻🇳',
                time: this.convertTime(timeStr),
            }));
        }

        return chapters;
    }

    async getChapterDetails(mangaId: string, chapterId: string): Promise<ChapterDetails> {
        const baseUrl = await this.getBaseUrl();
        const url = this.resolveUrl(chapterId, baseUrl);
        const $ = await this.fetchHTML(url);

        const pages: string[] = [];
        for (const obj of $('.list-image-detail img').toArray()) {
            const link = $(obj).attr('data-original') || $(obj).attr('data-src') || $(obj).attr('src');
            const normalized = normalizeUrl(link, baseUrl);
            if (normalized) pages.push(normalized);
        }

        return App.createChapterDetails({
            id: chapterId,
            mangaId,
            pages,
        });
    }

    async getHomePageSections(sectionCallback: (section: HomeSection) => void): Promise<void> {
        const baseUrl = await this.getBaseUrl();
        const featured = App.createHomeSection({
            id: 'featured',
            title: 'Truyện Đề Cử',
            containsMoreItems: false,
            type: HomeSectionType.featured,
        });
        const hot = App.createHomeSection({
            id: 'hot',
            title: 'Truyện Hot',
            containsMoreItems: true,
            type: HomeSectionType.singleRowNormal,
        });
        const newUpdated = App.createHomeSection({
            id: 'new_updated',
            title: 'Truyện mới cập nhật',
            containsMoreItems: true,
            type: HomeSectionType.singleRowNormal,
        });
        const boy = App.createHomeSection({
            id: 'boy',
            title: 'Truyện Tranh Con Trai',
            containsMoreItems: true,
            type: HomeSectionType.singleRowNormal,
        });
        const girl = App.createHomeSection({
            id: 'girl',
            title: 'Truyện Tranh Con Gái',
            containsMoreItems: true,
            type: HomeSectionType.singleRowNormal,
        });

        sectionCallback(featured);
        sectionCallback(hot);
        sectionCallback(newUpdated);
        sectionCallback(boy);
        sectionCallback(girl);

        const $home = await this.fetchHTML(`${baseUrl}/`);
        const featuredItems: PartialSourceManga[] = [];
        for (const element of $home('.owl-carousel .slide-item').toArray()) {
            const title = decodeHTMLEntity($home('.slide-info > h3 > a', element).text());
            const rawImg = $home('a > img', element).attr('data-src') || $home('a > img', element).attr('src');
            const image = normalizeUrl(rawImg, baseUrl);
            const id = $home('.slide-info > h3 > a', element).attr('href')?.trim() || title;
            const subtitle = decodeHTMLEntity($home('.detail-slide > a', element).text()) || undefined;
            if (id) {
                featuredItems.push(App.createPartialSourceManga({
                    mangaId: id,
                    image,
                    title: title || id,
                    subtitle,
                }));
            }
        }
        featured.items = featuredItems;
        sectionCallback(featured);

        newUpdated.items = parseViewMore($home, 'new_updated', baseUrl).slice(0, 20);
        sectionCallback(newUpdated);

        const $hot = await this.fetchHTML(`${baseUrl}/hot`);
        hot.items = parseViewMore($hot, 'hot', baseUrl).slice(0, 20);
        sectionCallback(hot);

        const $boy = await this.fetchHTML(`${baseUrl}/truyen-con-trai`);
        boy.items = parseViewMore($boy, 'boy', baseUrl).slice(0, 20);
        sectionCallback(boy);

        const $girl = await this.fetchHTML(`${baseUrl}/truyen-con-gai`);
        girl.items = parseViewMore($girl, 'girl', baseUrl).slice(0, 20);
        sectionCallback(girl);
    }

    async getViewMoreItems(homepageSectionId: string, metadata: any): Promise<PagedResults> {
        const baseUrl = await this.getBaseUrl();
        const page: number = metadata?.page ?? 1;
        let url = '';
        switch (homepageSectionId) {
            case 'hot':
                url = `${baseUrl}/hot?page=${page}`;
                break;
            case 'new_updated':
                url = `${baseUrl}/?page=${page}`;
                break;
            case 'boy':
                url = `${baseUrl}/truyen-con-trai?page=${page}`;
                break;
            case 'girl':
                url = `${baseUrl}/truyen-con-gai?page=${page}`;
                break;
            default:
                return App.createPagedResults({ results: [] });
        }

        const $ = await this.fetchHTML(url);
        const manga = parseViewMore($, homepageSectionId, baseUrl);
        const nextMeta = !isLastPage($) ? { page: page + 1 } : undefined;
        return App.createPagedResults({
            results: manga,
            metadata: nextMeta,
        });
    }

    async getSearchResults(query: SearchRequest, metadata: any): Promise<PagedResults> {
        const baseUrl = await this.getBaseUrl();
        const page = metadata?.page ?? 1;
        const tags = query.includedTags?.map(tag => tag.id) ?? [];
        const search = {
            cate: '',
            status: '2',
            sort: '1',
        };
        for (const value of tags) {
            const [prefix, val] = value.split('.');
            if (prefix === 'cate' && val) search.cate = val;
            if (prefix === 'status' && val) search.status = val;
            if (prefix === 'sort' && val) search.sort = val;
        }

        const url = encodeURI(`${baseUrl}/tim-truyen/${search.cate}?keyword=${query.title ?? ''}&sort=${search.sort}&status=${search.status}&page=${page}`);
        const $ = await this.fetchHTML(url);
        const tiles = parseSearch($, baseUrl);
        const nextMeta = !isLastPage($) ? { page: page + 1 } : undefined;

        return App.createPagedResults({
            results: tiles,
            metadata: nextMeta,
        });
    }

    async getSearchTags(): Promise<TagSection[]> {
        const baseUrl = await this.getBaseUrl();
        const $ = await this.fetchHTML(`${baseUrl}/tim-truyen`);

        const tags: Tag[] = [];
        const tagsStatus: Tag[] = [];
        const tagsSort: Tag[] = [];

        for (const tag of $('.categories-detail li:not(.active) > a').toArray()) {
            const label = decodeHTMLEntity($(tag).text());
            const slug = $(tag).attr('href')?.split('/').pop();
            if (!slug || !label) continue;
            tags.push(App.createTag({ id: `cate.${slug}`, label }));
        }

        for (const tag of $('#status-comic a').toArray()) {
            const label = decodeHTMLEntity($(tag).text());
            const val = $(tag).attr('href')?.split('=')[1];
            if (!val || !label) continue;
            tagsStatus.push(App.createTag({ id: `status.${val}`, label }));
        }

        for (const tag of $('.list-select > a').toArray()) {
            const label = decodeHTMLEntity($(tag).text());
            const val = $(tag).attr('href')?.split('=')[1];
            if (!val || !label) continue;
            tagsSort.push(App.createTag({ id: `sort.${val}`, label }));
        }

        return [
            App.createTagSection({ id: '1', label: 'Thể Loại', tags }),
            App.createTagSection({ id: '4', label: 'Trạng thái', tags: tagsStatus }),
            App.createTagSection({ id: '3', label: 'Sắp xếp theo', tags: tagsSort }),
        ];
    }
}
