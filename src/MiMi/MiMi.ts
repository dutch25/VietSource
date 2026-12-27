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

import { Parser } from './MiMiParser';
import {
    DEFAULT_BASE_URL,
    domainSettings,
    getDomain,
    resetSettings,
} from './MiMiSetting';

export const MiMiInfo: SourceInfo = {
    version: '1.1.7',
    name: 'MiMi',
    icon: 'icon.png',
    author: 'AlanNois',
    authorWebsite: 'https://github.com/AlanNois',
    description: 'Extension that pulls manga from MiMi',
    websiteBaseURL: DEFAULT_BASE_URL,
    contentRating: ContentRating.MATURE,
    sourceTags: [
        {
            text: 'Vietnamese',
            type: BadgeColor.BLUE
        },
        {
            text: '18+',
            type: BadgeColor.RED
        }
    ],
    intents:
        SourceIntents.MANGA_CHAPTERS |
        SourceIntents.HOMEPAGE_SECTIONS |
        SourceIntents.SETTINGS_UI |
        SourceIntents.CLOUDFLARE_BYPASS_REQUIRED
};

export class MiMi implements ChapterProviding, MangaProviding, SearchResultsProviding, HomePageSectionsProviding {

    stateManager = App.createSourceStateManager();
    parser = new Parser();

    private async getBaseUrl(): Promise<string> {
        return await getDomain(this.stateManager);
    }

    readonly requestManager = App.createRequestManager({
        requestsPerSecond: 3,
        requestTimeout: 15000,
        interceptor: {
            interceptRequest: async (request: Request): Promise<Request> => {
                const baseUrl = await this.getBaseUrl();
                request.headers = {
                    ...(request.headers ?? {}),
                    ...{
                        'referer': `${baseUrl}/`,
                        'user-agent': await this.requestManager.getDefaultUserAgent(),
                    }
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
            header: 'Cài đặt nguồn MiMi',
            isHidden: false,
            rows: async () => [
                domainSettings(this.stateManager),
                resetSettings(this.stateManager),
            ],
        });
    }

    private async apiRequest(endpoint: string, params = ''): Promise<any> {
        const baseUrl = await this.getBaseUrl();
        const url = `${baseUrl}/api/${endpoint}${params ? `?${params}` : ''}`;
        const request = App.createRequest({
            url,
            method: 'GET',
            headers: {
                'Accept': 'application/json',
            },
        });
        const response = await this.requestManager.schedule(request, 1);
        this.CloudFlareError(response.status);
        if (!response.data) {
            throw new Error('API response data is empty or undefined.');
        }
        return JSON.parse(response.data as string);
    }

    getMangaShareUrl(mangaId: string): string {
        return `${DEFAULT_BASE_URL}/manga/${mangaId}`;
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const response = await this.apiRequest(`manga/${mangaId}`);
        return this.parser.parseMangaDetails(response, mangaId);
    }

    async getChapters(mangaId: string): Promise<Chapter[]> {
        const response = await this.apiRequest(`manga/${mangaId}/chapters`);
        return this.parser.parseChaptersList(response, mangaId);
    }

    async getChapterDetails(mangaId: string, chapterId: string): Promise<ChapterDetails> {
        // chapterId is stored as "mangaId/chapterId"
        const realChapterId = chapterId.includes('/') ? chapterId.split('/')[1] : chapterId;
        const response = await this.apiRequest(`chapters/${realChapterId}`);
        const pages = this.parser.parseChapterDetails(response);
        return App.createChapterDetails({
            id: chapterId,
            mangaId,
            pages,
        });
    }

    async getSearchResults(query: SearchRequest, metadata: any): Promise<PagedResults> {
        const page = metadata?.page ? Number(metadata.page) : 1;
        const includedTags = query.includedTags ?? [];
        const authorTag = includedTags.find(t => t.id.startsWith('author:'));
        const genreTags = includedTags.filter(t => !t.id.startsWith('author:'));
        const genreParams = genreTags.map(t => t.id).join(',');

        let endpoint: string;
        let params: string;

        if (query.title) {
            endpoint = 'manga/search';
            params = `title=${encodeURIComponent(query.title)}&page=${page}&page_size=25`;
        } else if (authorTag) {
            const authorId = authorTag.id.replace('author:', '');
            // MiMi might use author query param for advanced-search
            endpoint = 'manga/advanced-search';
            params = `author=${authorId}&page=${page}&page_size=25`;
        } else if (genreParams) {
            endpoint = 'manga/advanced-search';
            params = `genre=${genreParams}&page=${page}&page_size=25`;
        } else {
            endpoint = 'manga/search';
            params = `page=${page}&page_size=25`;
        }

        const response = await this.apiRequest(endpoint, params);
        const mangas = this.parser.parseSearchResults(response.items ?? []);
        
        const hasNextPage = mangas.length > 0;

        metadata = hasNextPage ? { page: page + 1 } : undefined;

        return App.createPagedResults({
            results: mangas,
            metadata,
        });
    }

    async getHomePageSections(sectionCallback: (section: HomeSection) => void): Promise<void> {
        const sections = [
            App.createHomeSection({ id: 'genre_183_223', title: 'Private Section', containsMoreItems: true, type: HomeSectionType.singleRowNormal }),
            App.createHomeSection({ id: 'album_1665', title: 'Peak', containsMoreItems: true, type: HomeSectionType.singleRowNormal }),
            App.createHomeSection({ id: 'album_245', title: 'Peak 2', containsMoreItems: true, type: HomeSectionType.singleRowNormal }),
            App.createHomeSection({ id: 'album_6414', title: 'Art siêu nứng', containsMoreItems: true, type: HomeSectionType.singleRowNormal }),
            App.createHomeSection({ id: 'album_4805', title: 'Art siêu nứng 2', containsMoreItems: true, type: HomeSectionType.singleRowNormal }),
            App.createHomeSection({ id: 'album_605', title: 'Đáng theo dõi', containsMoreItems: true, type: HomeSectionType.singleRowNormal }),
            App.createHomeSection({ id: 'album_1426', title: 'Hidden Gem', containsMoreItems: true, type: HomeSectionType.singleRowNormal }),
            App.createHomeSection({ id: 'album_156', title: 'Cool Art', containsMoreItems: true, type: HomeSectionType.singleRowNormal }),
            App.createHomeSection({ id: 'popular', title: 'Phổ Biến Nhất', containsMoreItems: true, type: HomeSectionType.singleRowNormal }),
            App.createHomeSection({ id: 'latest', title: 'Mới Cập Nhật', containsMoreItems: true, type: HomeSectionType.singleRowNormal }),
        ];

        for (const section of sections) {
            sectionCallback(section);
            let response;

            switch (section.id) {
                case 'genre_183_223':
                    response = await this.apiRequest('manga/advanced-search', 'genre=183,223&exclude_genre=196,213,184,308,349,351,381&page=1&page_size=25');
                    break;
                case 'album_1665':
                    response = await this.apiRequest('albums/1665/manga', 'page=1&page_size=25');
                    break;
                case 'album_245':
                    response = await this.apiRequest('albums/245/manga', 'page=1&page_size=25');
                    break;
                case 'album_6414':
                    response = await this.apiRequest('albums/6414/manga', 'page=1&page_size=25');
                    break;
                case 'album_4805':
                    response = await this.apiRequest('albums/4805/manga', 'page=1&page_size=25');
                    break;
                case 'album_605':
                    response = await this.apiRequest('albums/605/manga', 'page=1&page_size=25');
                    break;
                case 'album_1426':
                    response = await this.apiRequest('albums/1426/manga', 'page=1&page_size=25');
                    break;
                case 'album_156':
                    response = await this.apiRequest('albums/156/manga', 'page=1&page_size=25');
                    break;
                case 'popular':
                    response = await this.apiRequest('manga', 'sort=views&exclude_genre=196&page=1&page_size=25');
                    break;
                case 'latest':
                    response = await this.apiRequest('manga', 'sort=updated_at&exclude_genre=196&page=1&page_size=25');
                    break;
                default:
                    continue;
            }

            section.items = this.parser.parseSearchResults(response.items ?? []);
            sectionCallback(section);
        }
    }

    async getViewMoreItems(homepageSectionId: string, metadata: any): Promise<PagedResults> {
        const page = metadata?.page ? Number(metadata.page) : 1;
        let response;

        switch (homepageSectionId) {
            case 'genre_183_223':
                response = await this.apiRequest('manga/advanced-search', `genre=183,223&exclude_genre=196,213,184,308,349,351,381&page=${page}&page_size=25`);
                break;
            case 'album_1665':
                response = await this.apiRequest('albums/1665/manga', `page=${page}&page_size=25`);
                break;
            case 'album_245':
                response = await this.apiRequest('albums/245/manga', `page=${page}&page_size=25`);
                break;
            case 'album_6414':
                response = await this.apiRequest('albums/6414/manga', `page=${page}&page_size=25`);
                break;
            case 'album_4805':
                response = await this.apiRequest('albums/4805/manga', `page=${page}&page_size=25`);
                break;
            case 'album_605':
                response = await this.apiRequest('albums/605/manga', `page=${page}&page_size=25`);
                break;
            case 'album_1426':
                response = await this.apiRequest('albums/1426/manga', `page=${page}&page_size=25`);
                break;
            case 'album_156':
                response = await this.apiRequest('albums/156/manga', `page=${page}&page_size=25`);
                break;
            case 'popular':
                response = await this.apiRequest('manga', `sort=views&exclude_genre=196&page=${page}&page_size=25`);
                break;
            case 'latest':
                response = await this.apiRequest('manga', `sort=updated_at&exclude_genre=196&page=${page}&page_size=25`);
                break;
            default:
                throw new Error('Invalid section ID');
        }

        const mangas = this.parser.parseSearchResults(response.items ?? []);
        const hasNextPage = mangas.length > 0;
        metadata = hasNextPage ? { page: page + 1 } : undefined;

        return App.createPagedResults({
            results: mangas,
            metadata,
        });
    }

    async getSearchTags(): Promise<TagSection[]> {
        // Attempt to fetch genres dynamically; fall back to empty if unavailable
        try {
            const response = await this.apiRequest('genres');
            return this.parser.parseTags(response);
        } catch {
            return this.parser.parseTags([]);
        }
    }

    CloudFlareError(status: number): void {
        if (status == 503 || status == 403) {
            throw new Error(`CLOUDFLARE BYPASS ERROR:\nPlease go to home page ${MiMiInfo.name} source and press the cloud icon.`);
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
            }
        });
    }
}
