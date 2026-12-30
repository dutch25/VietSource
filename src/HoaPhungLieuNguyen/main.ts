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
import { Parser } from './HoaPhungLieuNguyenParser';
import { DEFAULT_BASE_URL } from './HoaPhungLieuNguyenSetting';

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
        throw new Error(`HoaPhungLieuNguyen: HTTP ${res.status}`);
    }
    return Application.arrayBufferToUTF8String(data);
}

class HoaPhungLieuNguyenExtension {
    async initialise(): Promise<void> {}

    async getSettingsForm() {
        return new DomainSettingsForm(DEFAULT_BASE_URL);
    }

    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return [
            { id: 'hpln_full', title: 'Hỏa Phụng Liêu Nguyên - Trọn Bộ', type: DiscoverSectionType.featured },
            { id: 'hpln_taps', title: 'Danh Sách Theo Tập (Tập 1 - 82+)', type: DiscoverSectionType.simpleCarousel },
        ];
    }

    async getDiscoverSectionItems(section: DiscoverSection): Promise<PagedResults<DiscoverSectionItem>> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        try {
            const taps = JSON.parse(await fetchText(`${baseUrl}/wp-json/wp/v2/tap?per_page=100`));
            const allManga = parser.parseTapsList(taps, baseUrl) as any[];
            if (section.id === 'hpln_full') return { items: to09CarouselItems(allManga.slice(0, 1), true) };
            return { items: to09CarouselItems(allManga.slice(1), false) };
        } catch {
            if (section.id === 'hpln_full') {
                return {
                    items: [{
                        type: 'featuredCarouselItem',
                        mangaId: 'hoa-phung-lieu-nguyen-full',
                        title: 'Hỏa Phụng Liêu Nguyên (Toàn bộ hồi)',
                        imageUrl: `${baseUrl}/wp-content/uploads/2026/09/hoa-phung-lieu-nguyen-bia-hero.webp`,
                        supertitle: 'Full 637+ Hồi',
                    }],
                };
            }
            return { items: [] };
        }
    }

    async getSearchResults(query: SearchQuery<Record<string, unknown>>): Promise<PagedResults<SearchResultItem>> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const title = (query.title || '').trim().toLowerCase();
        const matches = 'hỏa phụng liêu nguyên hoa phung lieu nguyen ravages of time'.includes(title) || title === '';
        return {
            items: matches
                ? to09SearchItems([{
                    mangaId: 'hoa-phung-lieu-nguyen-full',
                    title: 'Hỏa Phụng Liêu Nguyên (Toàn bộ hồi)',
                    image: `${baseUrl}/wp-content/uploads/2026/09/hoa-phung-lieu-nguyen-bia-hero.webp`,
                    subtitleText: 'Hơn 637+ Hồi Full',
                }])
                : [],
        };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        if (mangaId === 'hoa-phung-lieu-nguyen-full') {
            return to09SourceManga(parser.parseMangaDetails(null, mangaId, baseUrl), ContentRating.EVERYONE, `${baseUrl}/`);
        }
        const $ = cheerio.load(await fetchText(`${baseUrl}/tap/${mangaId}/`));
        return to09SourceManga(parser.parseMangaDetails($, mangaId, baseUrl), ContentRating.EVERYONE, `${baseUrl}/tap/${mangaId}/`);
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const mangaId = sourceManga.mangaId;
        const url = mangaId === 'hoa-phung-lieu-nguyen-full' ? `${baseUrl}/tap/tap-1/hoi-1/` : `${baseUrl}/tap/${mangaId}/`;
        const $ = cheerio.load(await fetchText(url));
        return to09Chapters(parser.parseChaptersFromHtml($, mangaId) as any[], sourceManga);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const baseUrl = getStoredBaseUrl(DEFAULT_BASE_URL);
        const url = chapter.chapterId.startsWith('http')
            ? chapter.chapterId
            : `${baseUrl}${chapter.chapterId.startsWith('/') ? '' : '/'}${chapter.chapterId}`;
        const $ = cheerio.load(await fetchText(url));
        const details = parser.parseChapterDetails($, chapter.chapterId) as any;
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            pages: details.pages ?? [],
        };
    }
}

export const HoaPhungLieuNguyen = expose09Extension(new HoaPhungLieuNguyenExtension());
