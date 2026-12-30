import {
    CloudflareError,
    ContentRating,
    CookieStorageInterceptor,
    DiscoverSectionType,
    PaperbackInterceptor,
    type Chapter,
    type ChapterDetails,
    type Cookie,
    type DiscoverSection,
    type DiscoverSectionItem,
    type PagedResults,
    type Request,
    type Response,
    type SearchQuery,
    type SearchResultItem,
    type SourceManga,
} from '@paperback/types';
import * as cheerio from 'cheerio';
import { parseEpub, type EpubChapter } from '../epubParser';
import { exposeNovelSource, GenreSearchForm } from '../novelCommon';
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

async function resolveGoogleDriveDownload(gdUrl: string): Promise<ArrayBuffer> {
    const idMatch = gdUrl.match(/[?&]id=([^&]+)/i) || gdUrl.match(/\/file\/d\/([^/?#]+)/i);
    if (!idMatch?.[1]) {
        throw new Error('Link Google Drive không hợp lệ');
    }
    const fileId = idMatch[1];
    const ucUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
    const [res, data] = await Application.scheduleRequest({
        url: ucUrl,
        method: 'GET',
        headers: { Accept: 'application/epub+zip,*/*' },
    });
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`Google Drive: HTTP ${res.status}`);
    }
    const bytes = new Uint8Array(data);
    if (bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b) {
        return data;
    }

    const html = Application.arrayBufferToUTF8String(data);
    const $ = cheerio.load(html);
    const form = $('form#download-form');
    const action = form.attr('action');
    if (action) {
        const params: string[] = [];
        form.find('input[type="hidden"][name]').each((_, el) => {
            const name = $(el).attr('name');
            const val = $(el).attr('value') ?? '';
            if (name) params.push(`${encodeURIComponent(name)}=${encodeURIComponent(val)}`);
        });
        const confirmUrl = params.length ? `${action}?${params.join('&')}` : action;
        const [res2, data2] = await Application.scheduleRequest({
            url: confirmUrl,
            method: 'GET',
            headers: { Accept: 'application/epub+zip,*/*' },
        });
        if (res2.status >= 200 && res2.status < 300 && data2.byteLength >= 200) {
            return data2;
        }
    }
    throw new Error('Không tải được file EPUB từ Google Drive');
}

async function loadEpubForBook(bookPath: string): Promise<EpubChapter[]> {
    const cached = epubCache.get(bookPath);
    if (cached) return cached;

    const html = await fetchHtml(BASE + bookPath);
    const $ = cheerio.load(html);

    let mfUrl = '';
    let gdUrl = '';
    let fallbackUrl = '';

    const inspectLink = (href: string | undefined) => {
        const clean = href?.trim() ?? '';
        if (!clean || clean.startsWith('#')) return;
        if (/\.epub(?:\?|$)/i.test(clean) && !fallbackUrl) fallbackUrl = clean;
        else if (/mediafire\.com/i.test(clean) && !mfUrl) mfUrl = clean;
        else if (/drive\.google\.com/i.test(clean) && !gdUrl) gdUrl = clean;
    };

    $('[id="download"] table tr').each((_, tr) => {
        const rowText = $(tr).find('strong').text();
        const isEpubRow = /epub/i.test(rowText);
        $(tr).find('a[href]').each((__, a) => {
            const aText = $(a).text();
            if (isEpubRow || /epub/i.test(aText)) {
                inspectLink($(a).attr('href'));
            }
        });
    });

    if (!mfUrl && !gdUrl && !fallbackUrl) {
        $('[id="download"] a[href]').each((_, a) => {
            if (/epub/i.test($(a).text())) {
                inspectLink($(a).attr('href'));
            }
        });
    }

    let epubBuffer: ArrayBuffer;
    if (fallbackUrl || mfUrl) {
        const directUrl = fallbackUrl || await resolveMediaFireDirectUrl(mfUrl);
        const [res, data] = await Application.scheduleRequest({
            url: directUrl,
            method: 'GET',
            headers: { Accept: 'application/epub+zip,*/*' },
        });
        if (res.status < 200 || res.status >= 300 || data.byteLength < 200) {
            throw new Error(`Tải EPUB thất bại: HTTP ${res.status}`);
        }
        epubBuffer = data;
    } else if (gdUrl) {
        epubBuffer = await resolveGoogleDriveDownload(gdUrl);
    } else {
        throw new Error('Sách này chưa có link EPUB tải trực tiếp');
    }

    const chapters = parseEpub(new Uint8Array(epubBuffer));
    if (chapters.length === 0) {
        throw new Error('Không tách được chương nào từ file EPUB');
    }
    epubCache.set(bookPath, chapters);
    return chapters;
}

const cookieStorageInterceptor = new CookieStorageInterceptor({ storage: 'stateManager' });
let cachedUserAgent = '';

class DTVRequestInterceptor extends PaperbackInterceptor {
    constructor() {
        super('dtv_request_interceptor');
    }

    async interceptRequest(request: Request): Promise<Request> {
        if (!/dtv-ebook\.com\.vn/i.test(request.url)) {
            return request;
        }
        await cookieStorageInterceptor.interceptRequest(request);
        const storedCookies = cookieStorageInterceptor.cookiesForUrl(request.url);
        const cookieHeader = storedCookies.length
            ? storedCookies.map(c => `${c.name}=${c.value}`).join('; ')
            : undefined;
        if (!cachedUserAgent) {
            cachedUserAgent = await Application.getDefaultUserAgent();
        }
        request.headers = {
            Referer: BASE + '/',
            'User-Agent': cachedUserAgent,
            ...(request.headers ?? {}),
            ...(cookieHeader && !request.headers?.Cookie && !request.headers?.cookie ? { Cookie: cookieHeader } : {}),
        };
        return request;
    }

    async interceptResponse(request: Request, response: Response, data: ArrayBuffer): Promise<ArrayBuffer> {
        if (/dtv-ebook\.com\.vn/i.test(request.url)) {
            return cookieStorageInterceptor.interceptResponse(request, response, data);
        }
        return data;
    }
}

const dtvRequestInterceptor = new DTVRequestInterceptor();

const DTV_GENRES = [
    'Tiên Hiệp', 'Kiếm Hiệp', 'Huyền Huyễn', 'Ngôn Tình',
    'Trinh Thám', 'Kinh Dị', 'Văn Học', 'Tâm Lý - Kỹ Năng',
];

class DTVeBookExtension {
    async initialise(): Promise<void> {
        cachedUserAgent = await Application.getDefaultUserAgent();
        dtvRequestInterceptor.registerInterceptor();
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
            const isFeatured = idx === 0;
            const items: DiscoverSectionItem[] = parseCards($, khoi).map(x => isFeatured
                ? {
                    type: 'featuredCarouselItem' as const,
                    mangaId: x.mangaId,
                    title: x.title,
                    imageUrl: x.imageUrl,
                    ...(x.subtitle ? { supertitle: x.subtitle } : {}),
                }
                : {
                    type: 'simpleCarouselItem' as const,
                    mangaId: x.mangaId,
                    title: x.title,
                    imageUrl: x.imageUrl,
                    ...(x.subtitle ? { subtitle: x.subtitle } : {}),
                });

            if (title && items.length > 0) {
                sections.push({
                    id,
                    title,
                    type: isFeatured ? DiscoverSectionType.featured : DiscoverSectionType.simpleCarousel,
                });
                sectionItemsCache.set(id, items);
                if (href) {
                    sectionUrlCache.set(id, toLocalPath(href));
                }
            }
        });

        sections.push({ id: 'genres', title: 'Thể Loại', type: DiscoverSectionType.genres });
        sectionItemsCache.set('genres', DTV_GENRES.map(name => ({
            type: 'genresCarouselItem' as const,
            name,
            searchQuery: { title: '', filters: [{ id: 'genre', value: name }] },
        })));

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

    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        return new GenreSearchForm(
            DTV_GENRES.map(g => ({ id: g, title: g })),
            typeof query.metadata?.genre === 'string' ? query.metadata.genre : undefined,
        );
    }

    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata?: unknown): Promise<PagedResults<SearchResultItem>> {
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const genre = typeof query.metadata?.genre === 'string' ? query.metadata.genre : '';
        const rawKeyword = query.title?.trim() || genre;
        const kw = encodeURIComponent(rawKeyword);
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
        const rawImg = $('img.hinhdaidien').first().attr('src')
            || $('meta[property="og:image"]').attr('content')
            || '';
        const thumbnailUrl = novelImageUrl(rawImg, BASE, 'DTVeBook');
        const author = $('table.tblChiTietDiDong a[href*="type=tacgia"]').map((_, a) => $(a).text().trim()).get().join(', ')
            || 'Đang cập nhật';
        const synopsisEl = $('div.tabs-content > div#chitiet').first().clone();
        synopsisEl.find('script, style, noscript, iframe, meta, title, link, aside, .sidebar, .toc, .info-box, .tag-container, .clearfix, .twitter-share-button, .fb-like, section#download, section#format, section#faq, section.related-links').remove();
        const introSections = synopsisEl.find('section#intro, section#detail');
        const targetEl = introSections.length > 0 ? introSections : synopsisEl;
        targetEl.find('br').replaceWith('\n');
        targetEl.find('p, h2, h3, li').each((_, el) => { $(el).append('\n'); });
        const synopsis = targetEl.text()
            .replace(/[ \t]+/g, ' ')
            .replace(/\n[ \t]+/g, '\n')
            .replace(/\n{3,}/g, '\n\n')
            .trim()
            || $('meta[name="description"]').attr('content')?.trim()
            || '';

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
