import {
    ContentRating, DiscoverSectionType,
    type Chapter, type ChapterDetails, type DiscoverSection,
    type DiscoverSectionItem, type PagedResults, type SearchQuery,
    type SearchResultItem, type SourceManga,
} from '@paperback/types';
import { load } from 'cheerio';

const BASE = 'https://etruyen.io';

function localPath(value: string | undefined, prefix: string): string | undefined {
    if (!value) return undefined;
    const absolute = value.trim().replace(/^https?:\/\/etruyen\.io(?=\/|$)/i, '');
    if (/^(?:https?:)?\/\//i.test(absolute)) return undefined;
    const path = absolute.split(/[?#]/)[0];
    return path.startsWith(prefix) ? path.replace(/\/?$/, '/') : undefined;
}

function escapeXml(value: string): string {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function absoluteUrl(value: string): string {
    if (/^https?:\/\//i.test(value)) return value;
    if (value.startsWith('//')) return 'https:' + value;
    return BASE + (value.startsWith('/') ? value : '/' + value);
}

function chapterPage(value: string): number {
    const match = value.match(/[?&]chapter_page=(\d+)/);
    return match ? Number(match[1]) : 0;
}

async function fetchPage(path: string) {
    const [response, data] = await Application.scheduleRequest({
        url: absoluteUrl(path), method: 'GET',
        headers: { Referer: BASE + '/' },
    });
    if (response.status < 200 || response.status >= 300) {
        throw new Error('TruyenFull: HTTP ' + response.status);
    }
    return load(Application.arrayBufferToUTF8String(data));
}

function cards($: ReturnType<typeof load>): SearchResultItem[] {
    const found = new Map<string, SearchResultItem>();
    $('a[href*="/truyen/"]').each((_, element) => {
        const a = $(element);
        const path = localPath(a.attr('href'), '/truyen/');
        if (!path || !/^\/truyen\/[^/]+\/$/.test(path)) return;
        const image = a.find('img').first();
        const title = (a.attr('title') || image.attr('alt') || a.text()).trim();
        if (!title || title.length > 180 || /^(chương|đọc tiếp)/i.test(title)) return;
        const imageUrl = image.attr('data-src') || image.attr('src') || '';
        const old = found.get(path);
        if (!old || (!old.imageUrl && imageUrl)) {
            found.set(path, { mangaId: path, title, imageUrl: imageUrl ? absoluteUrl(imageUrl) : '' });
        }
    });
    return Array.from(found.values());
}

class TruyenFullImplementation {
    async initialise(): Promise<void> {}

    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return [{ id: 'latest', title: 'Truyện mới cập nhật', type: DiscoverSectionType.simpleCarousel }];
    }

    async getDiscoverSectionItems(section: DiscoverSection): Promise<PagedResults<DiscoverSectionItem>> {
        if (section.id !== 'latest') return { items: [] };
        const $ = await fetchPage('/');
        const items: DiscoverSectionItem[] = cards($).map(item => ({
            type: 'simpleCarouselItem', mangaId: item.mangaId, title: item.title, imageUrl: item.imageUrl,
        }));
        return { items };
    }

    async getSearchFilters(): Promise<[]> { return []; }

    async getSearchResults(query: SearchQuery, metadata: unknown): Promise<PagedResults<SearchResultItem>> {
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const $ = await fetchPage('/?s=' + encodeURIComponent(query.title || '') + '&post_type=tv6_story&paged=' + page);
        const items = cards($);
        const next = $('a.next, a.next.page-numbers, .pagination a[rel="next"]').length > 0;
        return next && items.length ? { items, metadata: page + 1 } : { items };
    }

    async getMangaDetails(mangaId: string): Promise<SourceManga> {
        const path = localPath(mangaId, '/truyen/');
        if (!path) throw new Error('Invalid story URL');
        const $ = await fetchPage(path);
        const primaryTitle = ($('h1').first().text() || $('meta[property="og:title"]').attr('content') || '').trim();
        if (!primaryTitle) throw new Error('Không tìm thấy truyện');
        const cover = $('meta[property="og:image"]').attr('content') || $('.book img, .info-holder img').first().attr('src') || '';
        const synopsis = $('.desc-text, .desc-text-full, .story-summary, .summary-content').first().text().trim()
            || $('meta[name="description"]').attr('content') || '';
        return {
            mangaId: path,
            mangaInfo: {
                primaryTitle, secondaryTitles: [], synopsis,
                thumbnailUrl: cover ? absoluteUrl(cover) : '',
                contentRating: ContentRating.MATURE,
                author: $('a[href*="/tac-gia/"]').first().text().trim() || undefined,
                shareUrl: absoluteUrl(path),
            },
        };
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const path = localPath(sourceManga.mangaId, '/truyen/');
        if (!path) throw new Error('Invalid story URL');
        const first = await fetchPage(path);
        const chapters = new Map<string, Chapter>();
        const append = ($: ReturnType<typeof load>) => {
            $('#list-chapter a[href*="/chuong/"]').each((_, element) => {
                const a = $(element);
                const id = localPath(a.attr('href'), '/chuong/');
                if (!id || chapters.has(id)) return;
                const title = (a.attr('title') || a.text()).trim();
                const match = title.match(/(?:chương|chapter)\s*([\d]+(?:[.,]\d+)?)/i);
                chapters.set(id, {
                    chapterId: id, sourceManga, langCode: 'vi',
                    chapNum: match ? Number(match[1].replace(',', '.')) : chapters.size + 1,
                    title,
                });
            });
        };
        append(first);
        const pages = new Set<number>();
        first('.pagination a[href*="chapter_page="]').each((_, element) => {
            const n = Number(chapterPage(first(element).attr('href') || ''));
            if (Number.isInteger(n) && n > 1) pages.add(n);
        });
        let last = Math.max(1, ...pages);
        for (let page = 2; page <= last; page++) {
            const current = await fetchPage(path + '?chapter_page=' + page);
            append(current);
            current('.pagination a[href*="chapter_page="]').each((_, element) => {
                const n = Number(chapterPage(current(element).attr('href') || ''));
                if (Number.isInteger(n) && n > last) last = n;
            });
        }
        if (!chapters.size) throw new Error('Không tìm thấy danh sách chương');
        return Array.from(chapters.values()).sort((a, b) => b.chapNum - a.chapNum);
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const path = localPath(chapter.chapterId, '/chuong/');
        if (!path) throw new Error('Invalid chapter URL');
        const $ = await fetchPage(path);
        const content = $('#chapter-c').first();
        content.find('script, style, iframe, #ads-chapter-top, .ads, .adsbygoogle').remove();
        content.find('br').replaceWith('\n');
        const text = content.text().trim();
        if (!text) throw new Error('Không tìm thấy nội dung chương');
        const paragraphs = text.split(/\n+/).map(line => line.trim()).filter(Boolean)
            .map(line => '<p>' + escapeXml(line) + '</p>').join('');
        const html = '<html xmlns="http://www.w3.org/1999/xhtml"><head></head><body>' + paragraphs + '</body></html>';
        // Paperback 0.9 supports HTML chapters. Older installed SDK typings only describe image chapters.
        return { id: chapter.chapterId, mangaId: chapter.sourceManga.mangaId, type: 'html', html } as unknown as ChapterDetails;
    }
}
export const TruyenFullExtension = new TruyenFullImplementation();
export { TruyenFullExtension as TruyenFullSource };
// The toolchain expects the export named after the source directory.

export { TruyenFullExtension as TruyenFull };



