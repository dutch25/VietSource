import {
    BadgeColor,
    Chapter,
    ChapterDetails,
    CloudflareBypassRequestProviding,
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
import { BatCaveParser } from './BatCaveParser';
import {
    DEFAULT_BASE_URL,
    domainSettings,
    getDomain,
    resetSettings,
} from './BatCaveSetting';

interface ChapterApiResponse {
    data?: {
        images?: string[];
    };
}

export const BatCaveInfo: SourceInfo = {
    version: '1.0.8',
    name: 'BatCave',
    icon: 'icon.png',
    author: 'Dutch25',
    authorWebsite: 'https://github.com/Dutch25',
    description: 'Extension for BatCave.biz - Read Western Comics (Marvel, DC, Indie) Online',
    contentRating: ContentRating.EVERYONE,
    websiteBaseURL: DEFAULT_BASE_URL,
    sourceTags: [
        { text: "English", type: BadgeColor.BLUE },
        { text: "Western Comics", type: BadgeColor.GREEN },
    ],
    intents:
        SourceIntents.MANGA_CHAPTERS |
        SourceIntents.HOMEPAGE_SECTIONS |
        SourceIntents.SETTINGS_UI |
        SourceIntents.CLOUDFLARE_BYPASS_REQUIRED,
};

export class BatCave extends Source implements CloudflareBypassRequestProviding {
    stateManager = App.createSourceStateManager();
    parser = new BatCaveParser();

    private async getBaseUrl(): Promise<string> {
        return await getDomain(this.stateManager);
    }

    readonly requestManager = App.createRequestManager({
        requestsPerSecond: 3,
        requestTimeout: 25000,
        interceptor: {
            interceptRequest: async (request: Request): Promise<Request> => {
                const baseUrl = await this.getBaseUrl();
                const hasReferer = Boolean(request.headers?.['referer'] || request.headers?.['Referer']);
                request.headers = {
                    ...(request.headers ?? {}),
                    ...(hasReferer ? {} : { 'referer': `${baseUrl}/` }),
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
            header: 'Cài đặt nguồn BatCave',
            isHidden: false,
            rows: async () => [
                domainSettings(this.stateManager),
                resetSettings(this.stateManager),
            ],
        });
    }

    override getMangaShareUrl(mangaId: string): string {
        return `${DEFAULT_BASE_URL}/${mangaId.replace(/^\/+/, '')}`;
    }

    private checkCloudflare(status: number, data?: string): void {
        if (
            status === 403 ||
            status === 503 ||
            (data && (
                data.includes('Just a moment...') ||
                data.includes('__guard_trust') ||
                data.includes('/_c/') ||
                data.includes('cf-challenge') ||
                data.includes('Enable JavaScript and cookies')
            ))
        ) {
            throw new Error(
                `CLOUDFLARE BYPASS ERROR:\nPlease go to ${BatCaveInfo.name} source and press the cloud icon to bypass Cloudflare / site protection.`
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

    private async fetchHtml(url: string): Promise<CheerioAPI> {
        const request = App.createRequest({ url, method: 'GET' });
        const response = await this.requestManager.schedule(request, 1);
        const body = response.data as string;
        this.checkCloudflare(response.status, body);
        return this.cheerio.load(body);
    }

    private async postFormHtml(url: string, formBody: string): Promise<CheerioAPI> {
        const request = App.createRequest({
            url,
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            data: formBody,
        });
        const response = await this.requestManager.schedule(request, 1);
        const body = response.data as string;
        this.checkCloudflare(response.status, body);
        return this.cheerio.load(body);
    }

    async getHomePageSections(sectionCallback: (section: HomeSection) => void): Promise<void> {
        const baseUrl = await this.getBaseUrl();

        const sections = [
            App.createHomeSection({
                id: 'popular',
                title: 'Popular Comics',
                containsMoreItems: true,
                type: HomeSectionType.singleRowNormal,
            }),
            App.createHomeSection({
                id: 'views',
                title: 'Most Viewed',
                containsMoreItems: true,
                type: HomeSectionType.singleRowNormal,
            }),
            App.createHomeSection({
                id: 'latest',
                title: 'Latest Releases',
                containsMoreItems: true,
                type: HomeSectionType.singleRowNormal,
            }),
        ];

        for (const section of sections) {
            sectionCallback(section);
        }

        try {
            const $pop = await this.postFormHtml(
                `${baseUrl}/comix/`,
                'dlenewssortby=rating&dledirection=desc&set_new_sort=dle_sort_cat_1&set_direction_sort=dle_direction_cat_1'
            );
            sections[0].items = this.parser.parseSearchMangas($pop, baseUrl).items;
            sectionCallback(sections[0]);
        } catch {
            // Keep empty on section failure
        }

        try {
            const $views = await this.postFormHtml(
                `${baseUrl}/comix/`,
                'dlenewssortby=news_read&dledirection=desc&set_new_sort=dle_sort_cat_1&set_direction_sort=dle_direction_cat_1'
            );
            sections[1].items = this.parser.parseSearchMangas($views, baseUrl).items;
            sectionCallback(sections[1]);
        } catch {
            // Keep empty on section failure
        }

        try {
            const $latest = await this.fetchHtml(`${baseUrl}/`);
            sections[2].items = this.parser.parseLatestMangas($latest, baseUrl).items;
            sectionCallback(sections[2]);
        } catch {
            // Keep empty on section failure
        }
    }

    async getViewMoreItems(homepageSectionId: string, metadata: any): Promise<PagedResults> {
        const baseUrl = await this.getBaseUrl();
        const page: number = metadata?.page ?? 1;
        const pageSegment = page > 1 ? `page/${page}/` : '';

        if (homepageSectionId === 'latest') {
            const $ = await this.fetchHtml(`${baseUrl}/${pageSegment}`);
            const { items, hasNextPage } = this.parser.parseLatestMangas($, baseUrl);
            return App.createPagedResults({
                results: items,
                metadata: hasNextPage ? { page: page + 1 } : undefined,
            });
        }

        const sortBy = homepageSectionId === 'views' ? 'news_read' : 'rating';
        const $ = await this.postFormHtml(
            `${baseUrl}/comix/${pageSegment}`,
            `dlenewssortby=${sortBy}&dledirection=desc&set_new_sort=dle_sort_cat_1&set_direction_sort=dle_direction_cat_1`
        );
        const { items, hasNextPage } = this.parser.parseSearchMangas($, baseUrl);
        return App.createPagedResults({
            results: items,
            metadata: hasNextPage ? { page: page + 1 } : undefined,
        });
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = await this.getBaseUrl();
        const cleanId = mangaId.replace(/^\/+/, '');
        const $ = await this.fetchHtml(`${baseUrl}/${cleanId}`);
        if ($('header.page__header').length === 0 && $('h1').length === 0) {
            throw new Error(
                `CLOUDFLARE BYPASS ERROR:\nPlease go to ${BatCaveInfo.name} source and press the cloud icon to refresh site protection.`
            );
        }
        return this.parser.parseMangaDetails($, cleanId, baseUrl);
    }

    async getChapters(mangaId: string): Promise<Chapter[]> {
        const baseUrl = await this.getBaseUrl();
        const cleanId = mangaId.replace(/^\/+/, '');
        const $ = await this.fetchHtml(`${baseUrl}/${cleanId}`);
        if ($('header.page__header').length === 0 && $('script').filter((_, el) => ($(el).html() || $(el).text() || '').includes('window.__DATA__')).length === 0) {
            throw new Error(
                `CLOUDFLARE BYPASS ERROR:\nPlease go to ${BatCaveInfo.name} source and press the cloud icon to refresh site protection.`
            );
        }
        return this.parser.parseChapters($);
    }

    async getChapterDetails(mangaId: string, chapterId: string): Promise<ChapterDetails> {
        const baseUrl = await this.getBaseUrl();
        const [newsId, rawChapId] = chapterId.split('/');
        const chapNumMatch = (rawChapId ?? '').match(/^\d+/);
        const numericChapId = chapNumMatch ? chapNumMatch[0] : (rawChapId ?? chapterId);

        const request = App.createRequest({
            url: `${baseUrl}/engine/ajax/controller.php?mod=api&action=reader/getChapterData`,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
                'Origin': baseUrl,
                'Referer': `${baseUrl}/reader/${newsId}/${numericChapId}`,
            },
            data: JSON.stringify({
                news_id: newsId,
                chapter_id: numericChapId,
            }),
        });

        const response = await this.requestManager.schedule(request, 1);
        const rawBody = response.data as string;
        this.checkCloudflare(response.status, rawBody);

        const parsed = JSON.parse(rawBody) as ChapterApiResponse;
        const images = parsed.data?.images ?? [];

        const pages = images.map((img) => {
            const trimmed = img.trim();
            return trimmed.startsWith('http')
                ? trimmed
                : `${baseUrl}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
        });

        if (pages.length === 0) {
            throw new Error(`No pages found for chapter ${chapterId}`);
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
        const pageSegment = page > 1 ? `page/${page}/` : '';
        const searchText = (query.title ?? '').trim();

        if (searchText) {
            const url = `${baseUrl}/search/${encodeURIComponent(searchText)}/${pageSegment}`;
            const $ = await this.fetchHtml(url);
            const { items, hasNextPage } = this.parser.parseSearchMangas($, baseUrl);
            return App.createPagedResults({
                results: items,
                metadata: hasNextPage ? { page: page + 1 } : undefined,
            });
        }

        const includedTags = query.includedTags ?? [];
        const publisherIds = includedTags
            .filter((t) => t.id.startsWith('p:'))
            .map((t) => t.id.slice(2));
        const genreIds = includedTags
            .filter((t) => t.id.startsWith('g:'))
            .map((t) => t.id.slice(2));

        const filterParts: string[] = [];
        if (publisherIds.length > 0) filterParts.push(`p=${publisherIds.join(',')}`);
        if (genreIds.length > 0) filterParts.push(`g=${genreIds.join(',')}`);
        if (filterParts.length === 0) {
            filterParts.push('y[from]=1926', `y[to]=${new Date().getFullYear()}`);
        }

        const url = `${baseUrl}/ComicList/${filterParts.join('/')}/${pageSegment}`;
        const $ = await this.postFormHtml(
            url,
            'dlenewssortby=rating&dledirection=desc&set_new_sort=dle_sort_xfilter&set_direction_sort=dle_direction_xfilter'
        );
        const { items, hasNextPage } = this.parser.parseSearchMangas($, baseUrl);
        return App.createPagedResults({
            results: items,
            metadata: hasNextPage ? { page: page + 1 } : undefined,
        });
    }

    async getSearchTags(): Promise<TagSection[]> {
        try {
            const baseUrl = await this.getBaseUrl();
            const $ = await this.fetchHtml(`${baseUrl}/comix/`);
            return this.parser.parseSearchTags($);
        } catch {
            return [];
        }
    }
}
