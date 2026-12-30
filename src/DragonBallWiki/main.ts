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
    expose09Extension,
    installLegacyAppShim,
    to09CarouselItems,
    to09Chapters,
    to09SearchItems,
    to09SourceManga,
} from '../native09Common';
import { Parser } from './DragonBallWikiParser';

installLegacyAppShim();

const BASE_URL = 'https://dragonballwiki.net/doctruyen';
const parser = new Parser();

async function fetchDoc(url: string): Promise<cheerio.CheerioAPI> {
    const [res, data] = await Application.scheduleRequest({
        url,
        method: 'GET',
        headers: { Referer: `${BASE_URL}/` },
    });
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`DragonBallWiki: HTTP ${res.status}`);
    }
    return cheerio.load(Application.arrayBufferToUTF8String(data));
}

class DragonBallWikiExtension {
    async initialise(): Promise<void> {}

    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return [
            { id: 'truyen-dang-hot', title: 'Truyện Đang Hot', type: DiscoverSectionType.featured },
            { id: 'truyen-moi-cap-nhat', title: 'Truyện Mới Cập Nhật', type: DiscoverSectionType.simpleCarousel },
            { id: 'truyen-da-hoan-thanh', title: 'Truyện Đã Hoàn Thành', type: DiscoverSectionType.simpleCarousel },
        ];
    }

    async getDiscoverSectionItems(section: DiscoverSection): Promise<PagedResults<DiscoverSectionItem>> {
        const $ = await fetchDoc(`${BASE_URL}/${section.id}/`);
        return { items: to09CarouselItems(parser.parseMangaList($) as any[], section.id === 'truyen-dang-hot') };
    }

    async getSearchResults(query: SearchQuery<Record<string, unknown>>): Promise<PagedResults<SearchResultItem>> {
        const $ = await fetchDoc(`${BASE_URL}/?s=${encodeURIComponent(query.title ?? '')}`);
        return { items: to09SearchItems(parser.parseMangaList($) as any[]) };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const $ = await fetchDoc(`${BASE_URL}/${mangaId}/`);
        return to09SourceManga(parser.parseMangaDetails($, mangaId), ContentRating.EVERYONE, `${BASE_URL}/${mangaId}`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const $ = await fetchDoc(`${BASE_URL}/${sourceManga.mangaId}/`);
        return to09Chapters(parser.parseChapters($, sourceManga.mangaId) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const $ = await fetchDoc(chapter.chapterId);
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages: parser.parsePages($),
        };
    }
}

export const DragonBallWiki = expose09Extension(new DragonBallWikiExtension());
