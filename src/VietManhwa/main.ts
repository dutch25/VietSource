import {
    ContentRating,
    DiscoverSectionType,
    type Chapter,
    type ChapterDetails,
    type DiscoverSection,
    type DiscoverSectionItem,
    type PagedResults,
    type SearchQuery,
    type SearchResultItem,
    type SourceManga,
} from '@paperback/types';
import * as cheerio from 'cheerio';
import {
    DomainSettingsForm,
    expose09Extension,
    getStoredBaseUrl,
    installLegacyAppShim,
    to09CarouselItems,
    to09Chapters,
    to09SearchItems,
    to09SourceManga,
} from '../native09Common';
import { Parser } from './VietManhwaParser';
import { DEFAULT_BASE_URL } from './VietManhwaSetting';

installLegacyAppShim();

const parser = new Parser();

async function fetchText(url: string): Promise<string> {
    const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
    const [res, data] = await Application.scheduleRequest({
        url,
        method: 'GET',
        headers: { Referer: `${baseUrl}/` },
    });
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`VietManhwa: HTTP ${res.status}`);
    }
    return Application.arrayBufferToUTF8String(data);
}

class VietManhwaExtension {
    async initialise(): Promise<void> {}

    async getSettingsForm() {
        return new DomainSettingsForm(DEFAULT_BASE_URL);
    }

    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return [
            { id: 'vietmanhwa_popular', title: 'Truyện Nổi Bật', type: DiscoverSectionType.featured },
            { id: 'vietmanhwa_latest', title: 'Danh Sách Mới Nhất', type: DiscoverSectionType.simpleCarousel },
        ];
    }

    async getDiscoverSectionItems(section: DiscoverSection, metadata?: unknown): Promise<PagedResults<DiscoverSectionItem>> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const url = section.id === 'vietmanhwa_popular' && page === 1
            ? `${baseUrl}/`
            : `${baseUrl}/danh-sach?trang=${page}`;
        const $ = cheerio.load(await fetchText(url));
        const items = to09CarouselItems(parser.parseMangaList($, baseUrl) as any[], section.id === 'vietmanhwa_popular' && page === 1);
        return items.length > 0 ? { items, metadata: page + 1 } : { items };
    }

    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata?: unknown): Promise<PagedResults<SearchResultItem>> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const searchTitle = encodeURIComponent((query.title || '').trim());
        const $ = cheerio.load(await fetchText(`${baseUrl}/danh-sach?keyword=${searchTitle}&trang=${page}`));
        const items = to09SearchItems(parser.parseMangaList($, baseUrl) as any[]);
        return items.length > 0 ? { items, metadata: page + 1 } : { items };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = cheerio.load(await fetchText(`${baseUrl}/manhwa-18/${mangaId}`));
        return to09SourceManga(parser.parseMangaDetails($, mangaId, baseUrl), ContentRating.ADULT, `${baseUrl}/manhwa-18/${mangaId}`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const $ = cheerio.load(await fetchText(`${baseUrl}/manhwa-18/${sourceManga.mangaId}`));
        return to09Chapters(parser.parseChapters($, sourceManga.mangaId) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const raw = await fetchText(`${baseUrl}/manhwa-18/${chapter.sourceManga.mangaId}/${chapter.chapterId}`);
        const details = parser.parseChapterDetails(raw, chapter.sourceManga.mangaId, chapter.chapterId) as any;
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages: details.pages ?? [],
        };
    }
}

export const VietManhwa = expose09Extension(new VietManhwaExtension());
