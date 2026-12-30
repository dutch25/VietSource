import {
    CloudflareError,
    ContentRating,
    CookieStorageInterceptor,
    DiscoverSectionType,
    type Chapter,
    type ChapterDetails,
    type Cookie,
    type DiscoverSection,
    type DiscoverSectionItem,
    type PagedResults,
    type Request,
    type SearchQuery,
    type SearchResultItem,
    type SourceManga,
} from '@paperback/types';
import * as cheerio from 'cheerio';
import { parseEpub, type EpubChapter } from '../epubParser';
import { exposeNovelSource } from '../novelCommon';
import { novelImageUrl } from '../novelImages';

const BASE = 'https://dtv-ebook.com.vn';

const epubCache = new Map<string, EpubChapter[]>();
const sectionUrlCache = new Map<string, string>();
const sectionItemsCache = new Map<string, DiscoverSectionItem[]>();

function toLocalPath(raw: string | undefined): string {
    if (!raw) return '';
    const trimmed = raw.trim().replace(/^https?:\/\/(?:www\.)?dtv-ebook\.com\.vn(?=\/|$)/i, '');
    return trimmed.startsWith('/') ? trimmed.split(/[?#]/)[0] : '/' + trimmed.split(/[?#]/)[0];
}

async function fetchHtml(url: string, referer = BASE + '/'): Promise<string> {
    const ua = await Application.getDefaultUserAgent();
    const storedCookies = cookieStorageInterceptor.cookiesForUrl(url);
    const cookieHeader = storedCookies.length
        ? storedCookies.map(c => `${c.name}=${c.value}`).join('; ')
        : undefined;
    const req = {
        url,
        method: 'GET' as const,
        headers: {
            Referer: referer,
            'User-Agent': ua,
            ...(cookieHeader ? { Cookie: cookieHeader } : {}),
        },
    };
    const [res, data] = await Application.scheduleRequest(req);
    const html = Application.arrayBufferToUTF8String(data);
    if (
        res.status === 403
        || res.status === 503
        || html.includes('cf-challenge')
        || html.includes('Just a moment...')
    ) {
        throw new CloudflareError({
            url: BASE + '/',
            method: 'GET',
            headers: {
                Referer: BASE + '/',
                'User-Agent': ua,
            },
        });
    }
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`DTVeBook: HTTP ${res.status}`);
    }
    return html;
}

function parseCards($: cheerio.CheerioAPI, rootSelector: any): SearchResultItem[] {
    const items: SearchResultItem[] = [];
    const seen = new Set<string>();

    $(rootSelector).find('li.itemtruyen').each((_, el) => {
        const desktop = $(el).find('div.hide-for-small-only').first();
        const scope = desktop.length ? desktop : $(el);
        const anchor = scope.find('h2.tensanpham > a, a.th.radius').first();
        const href = anchor.attr('href');
        const mangaId = toLocalPath(href);
        if (!mangaId || seen.has(mangaId)) return;

        const title = scope.find('h2.tensanpham > a').first().text().trim()
            || anchor.attr('title')?.trim()
            || '';
        if (!title) return;

        const rawImg = scope.find('img.hinhtruyen').first().attr('src')
            || scope.find('img').first().attr('data-src')
            || scope.find('img').first().attr('src')
            || '';
        const imageUrl = novelImageUrl(rawImg, BASE, 'DTVeBook');
        const subtitle = scope.find('div.tinhtrangtruyen > label.label').first().text().trim() || undefined;

        seen.add(mangaId);
        items.push({
            mangaId,
            title,
            imageUrl,
            ...(subtitle ? { subtitle } : {}),
        });
    });

    return items;
}

function hasNextPage($: cheerio.CheerioAPI, currentPage: number): boolean {
    let hasNext = false;
    $('ul.pagination li a').each((_, el) => {
        const text = $(el).text().trim();
        const num = Number(text);
        if (!isNaN(num) && num > currentPage) {
            hasNext = true;
            return false;
        }
        if (text === '»' || text === '›') {
            hasNext = true;
            return false;
        }
    });
    return hasNext;
}

async function resolveMediaFireDirectUrl(mfUrl: string): Promise<string> {
    const cleanUrl = mfUrl.replace(/^http:\/\//i, 'https://');
    const [res, data] = await Application.scheduleRequest({
        url: cleanUrl,
        method: 'GET',
        headers: { Referer: BASE + '/' },
    });
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`MediaFire: HTTP ${res.status}`);
    }
    const html = Application.arrayBufferToUTF8String(data);
    const match = html.match(/id=["']downloadButton["'][^>]*href=["']([^"']+)["']/i)
        || html.match(/href=["'](https:\/\/download\d+\.mediafire\.com\/[^"']+)["']/i);
    if (!match?.[1]) {
        throw new Error('Không tìm thấy link tải trực tiếp từ MediaFire');
    }
    return match[1];
}

async function loadEpubForBook(bookPath: string): Promise<EpubChapter[]> {
    const cached = epubCache.get(bookPath);
    if (cached) return cached;

    const html = await fetchHtml(BASE + bookPath);
    const $ = cheerio.load(html);

    let mfUrl = '';
    let fallbackUrl = '';
    $('#download table tr').each((_, tr) => {
        const rowText = $(tr).find('strong').text();
        if (!/epub/i.test(rowText)) return;
        $(tr).find('a[href]').each((__, a) => {
            const href = $(a).attr('href')?.trim() ?? '';
            if (/mediafire\.com/i.test(href) && !mfUrl) mfUrl = href;
            else if (/\.epub(?:\?|$)/i.test(href) && !fallbackUrl) fallbackUrl = href;
        });
    });

    const directUrl = mfUrl ? await resolveMediaFireDirectUrl(mfUrl) : fallbackUrl;
    if (!directUrl) {
        throw new Error('Sách này chưa có link EPUB tải trực tiếp');
    }

    const [res, data] = await Application.scheduleRequest({
        url: directUrl,
        method: 'GET',
        headers: { Accept: 'application/epub+zip,*/*' },
    });
    if (res.status < 200 || res.status >= 300 || data.byteLength < 200) {
        throw new Error(`Tải EPUB thất bại: HTTP ${res.status}`);
    }

    const chapters = parseEpub(new Uint8Array(data));
    if (chapters.length === 0) {
        throw new Error('Không tách được chương nào từ file EPUB');
    }
    epubCache.set(bookPath, chapters);
    return chapters;
}

const cookieStorageInterceptor = new CookieStorageInterceptor({ storage: 'stateManager' });

class DTVeBookExtension {
    async initialise(): Promise<void> {
        cookieStorageInterceptor.registerInterceptor();
    }

    async saveCloudflareBypassCookies(cookies: Cookie[]): Promise<void> {
        for (const cookie of cookies) {
            cookieStorageInterceptor.setCookie(cookie);
        }
    }

    async cloudflareBypassCompleted(
        _request: Request,
        cookies: Cookie[],
        _localStorage: Record<string, string>,
    ): Promise<void> {
        await this.saveCloudflareBypassCookies(cookies);
    }

    async getDiscoverSections(): Promise<DiscoverSection[]> {
        const html = await fetchHtml(BASE + '/');
        const $ = cheerio.load(html);
        const sections: DiscoverSection[] = [];

        $('div.khoi').each((idx, khoi) => {
            const titleAnchor = $(khoi).find('> div.tieu_de > a').first();
            const title = titleAnchor.text().trim() || $(khoi).find('> div.tieu_de').text().trim();
            const href = titleAnchor.attr('href');
            const id = String(idx);
            const items = parseCards($, khoi).map(x => ({
                type: 'simpleCarouselItem' as const,
                mangaId: x.mangaId,
                title: x.title,
                imageUrl: x.imageUrl,
                ...(x.subtitle ? { subtitle: x.subtitle } : {}),
            }));

            if (title && items.length > 0) {
                sections.push({
                    id,
                    title,
                    type: DiscoverSectionType.simpleCarousel,
                });
                sectionItemsCache.set(id, items);
                if (href) {
                    sectionUrlCache.set(id, toLocalPath(href));
                }
            }
        });

        return sections;
    }

    async getDiscoverSectionItems(section: DiscoverSection, metadata?: unknown): Promise<PagedResults<DiscoverSectionItem>> {
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        if (page === 1) {
            const cached = sectionItemsCache.get(section.id);
            const catPath = sectionUrlCache.get(section.id);
            if (cached && cached.length > 0) {
                return catPath ? { items: cached, metadata: 2 } : { items: cached };
            }
        }

        const catPath = sectionUrlCache.get(section.id);
        if (!catPath) return { items: [] };

        const pagePath = page === 1
            ? catPath
            : catPath.replace(/\.html$/i, '') + `/${page}.html`;
        const html = await fetchHtml(BASE + pagePath);
        const $ = cheerio.load(html);
        const items: DiscoverSectionItem[] = parseCards($, 'div.khoi').map(x => ({
            type: 'simpleCarouselItem',
            mangaId: x.mangaId,
            title: x.title,
            imageUrl: x.imageUrl,
            ...(x.subtitle ? { subtitle: x.subtitle } : {}),
        }));
        return items.length && hasNextPage($, page)
            ? { items, metadata: page + 1 }
            : { items };
    }

    async getSearchResults(query: SearchQuery, metadata?: unknown): Promise<PagedResults<SearchResultItem>> {
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const kw = encodeURIComponent(query.title?.trim() || '');
        const url = page === 1
            ? `${BASE}/tim-kiem.html?keyword=${kw}`
            : `${BASE}/tim-kiem/${kw}/${page}.html`;
        const html = await fetchHtml(url);
        const $ = cheerio.load(html);
        const items = parseCards($, 'div.khoi');
        return items.length && hasNextPage($, page)
            ? { items, metadata: page + 1 }
            : { items };
    }

    async getMangaDetails(id: string): Promise<SourceManga> {
        const bookPath = toLocalPath(id);
        const html = await fetchHtml(BASE + bookPath);
        const $ = cheerio.load(html);

        const title = $('table.tblChiTietDiDong h2.ten_san_pham').first().text().trim()
            || $('h1').first().text().trim()
            || bookPath;
        const rawImg = $('.mautrang .large-9 img.hinhdaidien').first().attr('src')
            || $('meta[property="og:image"]').attr('content')
            || '';
        const thumbnailUrl = novelImageUrl(rawImg, BASE, 'DTVeBook');
        const author = $('table.tblChiTietDiDong a[href*="type=tacgia"]').map((_, a) => $(a).text().trim()).get().join(', ')
            || 'Đang cập nhật';
        const synopsis = $('div.tabs-content > div#chitiet').text().replace(/\s+/g, ' ').trim();

        return {
            mangaId: bookPath,
            mangaInfo: {
                primaryTitle: title,
                secondaryTitles: [],
                synopsis,
                author,
                artist: author,
                thumbnailUrl,
                contentRating: ContentRating.MATURE,
                contentType: 'novel',
                shareUrl: BASE + bookPath,
            },
        };
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const bookPath = toLocalPath(sourceManga.mangaId);
        const chapters = await loadEpubForBook(bookPath);
        return chapters
            .map((ch) => ({
                chapterId: `${bookPath}::${ch.index}`,
                sourceManga,
                title: ch.title,
                chapNum: ch.index,
                langCode: 'vi',
            }))
            .reverse();
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const sep = chapter.chapterId.lastIndexOf('::');
        const bookPath = sep > 0 ? chapter.chapterId.slice(0, sep) : chapter.sourceManga.mangaId;
        const idx = Number(sep > 0 ? chapter.chapterId.slice(sep + 2) : 1);
        const chapters = await loadEpubForBook(toLocalPath(bookPath));
        const target = chapters.find(c => c.index === idx);
        if (!target) {
            throw new Error(`Không tìm thấy chương ${idx} trong EPUB`);
        }
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            type: 'html',
            html: target.html,
        };
    }
}

export const DTVeBook = exposeNovelSource(new DTVeBookExtension());
