import {
    ContentRating, DiscoverSectionType, PaperbackInterceptor, type Chapter, type ChapterDetails, type DiscoverSection,
    type DiscoverSectionItem, type PagedResults, type Request, type SearchQuery, type SearchResultItem, type SourceManga,
} from '@paperback/types';
import { parse } from 'parse5';
import { type ImageNode, novelCardImage, novelImageUrl } from '../novelImages';
import { REAL_COVERS } from './realCovers';
import { COVER_FORMATS } from './coverFormats';
import { exposeNovelSource, GenreSearchForm } from '../novelCommon';

const BASE = 'https://truyenfull.live';
function preview(path: string, original = ''): string {
    if (original.trim()) return novelImageUrl(original, BASE, 'TruyenFull');
    const cover = REAL_COVERS[path];
    if (cover) return 'https://dutch25.github.io/VietSource/0.9/stable/TruyenFull/static/real-covers/' +
        cover + '.' + (COVER_FORMATS[cover] || 'jpg');
    return novelImageUrl('', BASE, 'TruyenFull');
}
const SECTIONS = [
    { id: 'adaptations', title: 'Nguyên tác manhua', path: '' },
    { id: 'hot', title: 'Truyện hot', path: '/danh-sach/truyen-hot/' },
    { id: 'new', title: 'Mới cập nhật', path: '/danh-sach/truyen-moi/' },
    { id: 'complete', title: 'Truyện hoàn thành', path: '/danh-sach/truyen-full/' },
];
const ADAPTATIONS: [string, string, string?][] = [
    ['/truyen-dau-pha-thuong-khung/', 'Đấu Phá Thương Khung'],
    ['/the-gioi-hoan-my/', 'Thế Giới Hoàn Mỹ'],
    ['/linh-vu-thien-ha/', 'Linh Vũ Thiên Hạ'],
    ['/vu-dong-can-khon/', 'Vũ Động Càn Khôn'],
    ['/nguyen-ton/', 'Nguyên Tôn'],
    ['/dai-chua-te/', 'Đại Chúa Tể'],
    ['/nhat-niem-vinh-hang/', 'Nhất Niệm Vĩnh Hằng'],
    ['/gia-thien/', 'Già Thiên'],
    ['/de-ba/', 'Đế Bá'],
    ['/than-dao-dan-ton-6060282/', 'Thần Đạo Đan Tôn'],
    ['/van-co-chi-ton/', 'Vạn Cổ Chí Tôn'],
    ['/vo-thuong-sat-than/', 'Vô Thượng Sát Thần'],
    ['/ngao-the-dan-than/', 'Ngạo Thế Đan Thần'],
    ['/doc-ton-tam-gioi/', 'Độc Tôn Tam Giới'],
    ['/vu-than-chua-te/', 'Võ Thần Chúa Tể'],
    ['/vinh-hang-thanh-vuong/', 'Vĩnh Hằng Thánh Vương'],
    ['/dau-la-dai-luc-230420/', 'Đấu La Đại Lục', 'https://static.truyenfull.live/cover/o/v8Vu5kDRJ6bLmFa8UlO35WNKN4IWw5fGa-lYVbX8pWghNYFtWO_j-35SoBsIu769aH6so3x1duOh34RtH58A/truyenfull.live-dau-la-dai-luc-230420.webp'],
    ['/muc-than-ky/', 'Mục Thần Ký', 'https://static.truyenfull.live/cover/u8MjPzW_5KJI3TmkEvulj6S16wSt6ECRvhB0iGORDuvjfKzxOmPvPDeXzgsH9OMyKFCVfIGinZ259jMOFGf3CiJDg8wzmC4TUtA/truyenfull.live-muc-than-ky.webp'],
    ['/bach-luyen-thanh-than-290820/', 'Bách Luyện Thành Thần', 'https://static.truyenfull.live/cover/o/vjiCBNGNFhui16jLNqgJf1URsBal5Zu4pVAhB_yPAsTXqOjQQO7yvTPsdoqKOKFQPmtwbSNi816UExS3OVXY/truyenfull.live-bach-luyen-thanh-than-290820.webp'],
    ['/toan-chuc-cao-thu/', 'Toàn Chức Cao Thủ', 'https://static.truyenfull.live/cover/o/vN5gHZJi-BJIeQK4MgSke9BNCfaVCm55X58ocgFWQPxDJdelLsXHJlSJFxpW8qBNauS6N02CEUhis/truyenfull.live-toan-chuc-cao-thu.webp'],
    ['/yeu-than-ky/', 'Yêu Thần Ký', 'https://static.truyenfull.live/cover/o/vx6vYbPtJH2nqQrH7694K_fbl2VB2P3_YqaZ5ANfVbQK-sIGroL7Sf-xvhcxblFUi-GiQjDFZ-RcpHdduNso/truyenfull.live-yeu-than-ky.webp'],
    ['/dai-phung-da-canh-nhan/', 'Đại Phụng Đả Canh Nhân', 'https://static.truyenfull.live/cover/usRX_zOcD7unmI2P4BgVcaL1xDXeJgLwi73liO9l5xAU7Aip_gJjVCQKe5mCOIczahdx1juq7pVOKGK_RQtRwmZAk9zng8pOmDA/truyenfull.live-dai-phung-da-canh-nhan.webp'],
    ['/quy-bi-chi-chu/', 'Quỷ Bí Chi Chủ', 'https://static.truyenfull.live/cover/uBb4LqwfRkwbJCkqwx_0qBiEQbQq68jHcnuDPT_Nsb82mdZI/truyenfull.live-quy-bi-chi-chu.webp'],
    ['/vu-luyen-dien-phong/', 'Vũ Luyện Điên Phong', 'https://static.truyenfull.live/cover/o/vpleHSESrNt3aYVjOZ9afBRFIpm3qrOvIOETMtQggXxMB0xMFG2GUhAfYrmZRcA36LfcBccEcbIGL9U2Lifs/truyenfull.live-vu-luyen-dien-phong.webp'],
];
interface Node extends ImageNode {
    value?: string;
    parentNode?: Node;
    childNodes?: Node[];
}
function attr(node: Node, name: string): string {
    return node.attrs?.find(a => a.name === name)?.value ?? '';
}
function find(node: Node, test: (n: Node) => boolean): Node[] {
    const result: Node[] = [], stack = [node];
    while (stack.length) {
        const current = stack.pop()!;
        if (test(current)) result.push(current);
        const children = current.childNodes ?? [];
        for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
    }
    return result;
}
function text(node: Node, reading = false): string {
    if (node.nodeName === '#text') return node.value ?? '';
    if (['script', 'style', 'iframe', 'noscript'].includes(node.tagName ?? '')) return '';
    if (reading && node.tagName === 'br') return '\n';
    const value = (node.childNodes ?? []).map(n => text(n, reading)).join('');
    return reading && ['p', 'div'].includes(node.tagName ?? '') ? value + '\n' : value;
}
function local(value: string): string {
    const raw = value.trim().replace(/^https?:\/\/truyenfull\.live(?=\/|$)/i, '');
    if (/^(?:https?:)?\/\//i.test(raw)) return '';
    const path = raw.split(/[?#]/)[0];
    return /^\/[a-z0-9-]+(?:\/chuong-[a-z0-9-]+)?\/?$/i.test(path) ? path.replace(/\/?$/, '/') : '';
}
function storyPath(path: string): boolean {
    return /^\/[a-z0-9-]+\/$/i.test(path) && !/^\/(?:tim-kiem|danh-sach|the-loai|tac-gia)\/$/i.test(path);
}
function meta(root: Node, key: string): string {
    const n = find(root, x => x.tagName === 'meta' && (attr(x, 'property') === key || attr(x, 'name') === key))[0];
    return n ? attr(n, 'content') : '';
}
function escapeXml(value: string): string {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
async function sleepSec(sec: number): Promise<void> {
    if (typeof (Application as unknown as { sleep?: unknown }).sleep === 'function') {
        return (Application as unknown as { sleep: (s: number) => Promise<void> }).sleep(sec);
    }
    if (typeof setTimeout === 'function') return new Promise(r => setTimeout(r, sec * 1000));
}
const pageCache = new Map<string, { ts: number; node: Node }>();
const chaptersCache = new Map<string, { ts: number; items: Chapter[] }>();

async function page(path: string): Promise<Node> {
    const cached = pageCache.get(path);
    if (cached && Date.now() - cached.ts < 120000) return cached.node;
    for (let attempt = 0; attempt < 3; attempt++) {
        let result: [{ status: number; headers?: Record<string, string> }, ArrayBuffer];
        try {
            result = await Application.scheduleRequest({
                url: BASE + path, method: 'GET', headers: { Referer: BASE + '/' },
            });
        } catch (error) {
            if (attempt >= 2) throw error;
            await sleepSec(1.5 * (attempt + 1));
            continue;
        }
        const [response, data] = result;
        if (response.status === 429 || response.status === 503) {
            const ra = Number(response.headers?.['retry-after'] ?? response.headers?.['Retry-After']);
            const waitSec = !isNaN(ra) && ra > 0 && ra <= 15 ? ra : 2.0 * (attempt + 1);
            await sleepSec(waitSec);
            continue;
        }
        if (response.status < 200 || response.status >= 300) throw new Error('TruyenFull: HTTP ' + response.status);
        const node = parse(Application.arrayBufferToUTF8String(data)) as unknown as Node;
        pageCache.set(path, { ts: Date.now(), node });
        return node;
    }
    throw new Error('TruyenFull: Request failed');
}
function cards(root: Node): SearchResultItem[] {
    const result = new Map<string, SearchResultItem>();
    for (const heading of find(root, n => n.tagName === 'h3')) {
        let anchor: Node | undefined = find(heading, n => n.tagName === 'a')[0] ?? heading;
        while (anchor && anchor.tagName !== 'a') anchor = anchor.parentNode;
        if (!anchor) continue;
        const path = local(attr(anchor, 'href'));
        const title = text(heading).trim();
        if (!storyPath(path) || !title || result.has(path)) continue;
        let chapSub: string | undefined;
        let parent = anchor.parentNode;
        for (let depth = 0; parent && depth < 4; depth++, parent = parent.parentNode) {
            const rawText = text(parent).replace(/\s+/g, ' ').trim();
            if (rawText.length > 500) break;
            const match = rawText.match(/Chương\s*\d+(?:\.\d+)?/i)?.[0]
                || (/\bFull\b/i.test(rawText) ? 'Full' : undefined);
            if (match) {
                chapSub = match;
                break;
            }
        }
        result.set(path, {
            mangaId: path, title, imageUrl: preview(path, novelCardImage(anchor)),
            ...(chapSub ? { subtitle: chapSub } : {}),
        });
    }
    return Array.from(result.values());
}

class TruyenFullInterceptor extends PaperbackInterceptor {
    constructor() {
        super('TruyenFullImageReferer');
    }
    override async interceptRequest(request: Request): Promise<Request> {
        if (request.url.includes('truyenfull.live')) {
            request.headers = {
                ...(request.headers ?? {}),
                Referer: BASE + '/',
                'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.3 Mobile/15E148 Safari/604.1',
                Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
            };
        }
        return request;
    }
    override async interceptResponse(_request: Request, _response: any, data: ArrayBuffer): Promise<ArrayBuffer> {
        return data;
    }
}

const GENRES: [string, string][] = [
    ['Tiên Hiệp', 'tien-hiep'], ['Huyền Huyễn', 'huyen-huyen'], ['Ngôn Tình', 'ngon-tinh'],
    ['Kiếm Hiệp', 'kiem-hiep'], ['Đô Thị', 'do-thi'], ['Hệ Thống', 'he-thong'],
    ['Xuyên Không', 'xuyen-khong'], ['Cổ Đại', 'co-dai'],
];

class TruyenFullExtension {
    private readonly interceptor = new TruyenFullInterceptor();

    async initialise(): Promise<void> {
        this.interceptor.registerInterceptor();
    }
    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return [
            ...SECTIONS.map(({ id, title }) => ({
                id,
                title,
                type: id === 'hot' ? DiscoverSectionType.featured : DiscoverSectionType.simpleCarousel,
            })),
            { id: 'genres', title: 'Thể Loại', type: DiscoverSectionType.genres },
        ];
    }
    async getDiscoverSectionItems(section: DiscoverSection, metadata?: unknown): Promise<PagedResults<DiscoverSectionItem>> {
        if (section.id === 'genres') {
            return {
                items: [...GENRES].sort((a, b) => a[0].localeCompare(b[0], 'vi', { sensitivity: 'base' })).map(([name, slug]) => ({
                    type: 'genresCarouselItem' as const,
                    name,
                    searchQuery: { title: '', filters: [{ id: 'genre', value: slug }] },
                })),
            };
        }
        const entry = SECTIONS.find(s => s.id === section.id);
        if (!entry) return { items: [] };
        if (entry.id === 'adaptations') return { items: ADAPTATIONS.map(([path, title, coverUrl]) => ({
            type: 'simpleCarouselItem' as const, mangaId: path, title, imageUrl: preview(path, coverUrl || ''),
        })) };
        const rawPage = typeof metadata === 'number' ? metadata
            : typeof metadata === 'string' ? Number(metadata)
            : (metadata && typeof metadata === 'object' && typeof (metadata as { page?: unknown }).page === 'number')
                ? (metadata as { page: number }).page
                : 1;
        const number = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;
        const root = await page(entry.path + (number > 1 ? 'trang-' + number + '/' : ''));
        const isFeatured = entry.id === 'hot';
        const items = cards(root).map(item => isFeatured
            ? {
                type: 'featuredCarouselItem', mangaId: item.mangaId, title: item.title, imageUrl: item.imageUrl,
                ...(item.subtitle ? { supertitle: item.subtitle } : {}),
            } as DiscoverSectionItem
            : {
                type: 'simpleCarouselItem', mangaId: item.mangaId, title: item.title, imageUrl: item.imageUrl,
                ...(item.subtitle ? { subtitle: item.subtitle } : {}),
            } as DiscoverSectionItem);
        const next = find(root, n => n.tagName === 'a' &&
            attr(n, 'href').includes(entry.path + 'trang-' + (number + 1) + '/')).length > 0;
        return next && items.length ? { items, metadata: number + 1 } : { items };
    }
    async getViewMoreItems(id: string, metadata: unknown): Promise<PagedResults<DiscoverSectionItem>> {
        const section = (await this.getDiscoverSections()).find(s => s.id === id);
        return section ? this.getDiscoverSectionItems(section, metadata) : { items: [] };
    }
    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        return new GenreSearchForm(
            GENRES.map(([title, id]) => ({ id, title })),
            typeof query.metadata?.genre === 'string' ? query.metadata.genre : undefined,
        );
    }
    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: 'default', label: 'Mặc định' },
            { id: 'hot', label: 'Truyện Hot' },
            { id: 'full', label: 'Hoàn thành' },
        ];
    }
    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata: unknown, sortingOption?: { id: string }): Promise<PagedResults<SearchResultItem>> {
        const rawPage = typeof metadata === 'number' ? metadata
            : typeof metadata === 'string' ? Number(metadata)
            : (metadata && typeof metadata === 'object' && typeof (metadata as { page?: unknown }).page === 'number')
                ? (metadata as { page: number }).page
                : 1;
        const number = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;
        const metaObj = query.metadata as Record<string, unknown> | undefined;
        let genre = typeof metaObj?.genre === 'string' ? metaObj.genre
            : Array.isArray(metaObj?.genres) && metaObj.genres.length > 0 ? String(metaObj.genres[0])
            : '';
        if (!genre && Array.isArray((query as { filters?: unknown[] }).filters)) {
            for (const f of (query as { filters: Array<{ id?: string; value?: unknown }> }).filters) {
                if (f?.id === 'genre' || f?.id === 'genres') {
                    if (typeof f.value === 'string' && f.value) { genre = f.value; break; }
                    if (Array.isArray(f.value) && f.value.length > 0) { genre = String(f.value[0]); break; }
                }
            }
        }
        let path: string;
        if (genre && !query.title?.trim()) {
            const fullSuffix = sortingOption?.id === 'full' ? 'hoan/' : '';
            path = `/the-loai/${genre}/${fullSuffix}${number > 1 ? 'trang-' + number + '/' : ''}`;
        } else if (!query.title?.trim() && sortingOption?.id === 'hot') {
            path = `/danh-sach/truyen-hot/${number > 1 ? 'trang-' + number + '/' : ''}`;
        } else if (!query.title?.trim() && sortingOption?.id === 'full') {
            path = `/danh-sach/truyen-full/${number > 1 ? 'trang-' + number + '/' : ''}`;
        } else {
            path = '/tim-kiem/?tukhoa=' + encodeURIComponent(query.title || '') + (number > 1 ? '&page=' + number : '');
        }
        const root = await page(path);
        const items = cards(root);
        const next = find(root, n => n.tagName === 'a' && (attr(n, 'rel') === 'next' ||
            /(?:^|\s)next(?:\s|$)/.test(attr(n, 'class')) ||
            (genre && attr(n, 'href').includes(`/the-loai/${genre}/trang-${number + 1}/`)))).length;
        return next && items.length ? { items, metadata: number + 1 } : { items };
    }
    async getMangaDetails(id: string): Promise<SourceManga> {
        const path = local(id);
        if (!storyPath(path)) throw new Error('Invalid TruyenFull story URL');
        const root = await page(path);
        const heading = find(root, n => n.tagName === 'h1')[0];
        const title = (heading && text(heading).trim()) || meta(root, 'og:title');
        if (!title) throw new Error('Không tìm thấy truyện');
        return { mangaId: path, mangaInfo: {
            primaryTitle: title, secondaryTitles: [], synopsis: meta(root, 'og:description') || meta(root, 'description'),
            thumbnailUrl: preview(path, meta(root, 'og:image')),
            contentRating: ContentRating.MATURE, contentType: 'novel', shareUrl: BASE + path,
        } };
    }
    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const path = local(sourceManga.mangaId);
        if (!storyPath(path)) throw new Error('Invalid TruyenFull story URL');
        const cached = chaptersCache.get(path);
        if (cached && Date.now() - cached.ts < 180000) return cached.items;

        const chapters = new Map<string, Chapter>();
        const firstRoot = await page(path);
        let maxPage = 1;
        for (const a of find(firstRoot, n => n.tagName === 'a')) {
            const href = attr(a, 'href').replace(/^https?:\/\/truyenfull\.live/i, '').split(/[?#]/)[0];
            const m = href.match(/\/trang-(\d+)\/?$/i);
            if (m) maxPage = Math.max(maxPage, Number(m[1]));
        }

        const collectFrom = (root: Node): number => {
            const list = find(root, n => attr(n, 'class').split(/\s+/).includes('list-chapter'))[0];
            if (!list) return 0;
            let maxChap = 0;
            for (const a of find(list, n => n.tagName === 'a')) {
                const id = local(attr(a, 'href'));
                if (!id.startsWith(path + 'chuong-')) continue;
                const num = Number(id.match(/\/chuong-(\d+)/)?.[1] ?? 0);
                if (num > maxChap) maxChap = num;
                if (!chapters.has(id)) {
                    chapters.set(id, { chapterId: id, sourceManga, title: text(a).trim(), chapNum: num, langCode: 'vi' });
                }
            }
            return maxChap;
        };

        const firstMax = collectFrom(firstRoot);
        if (maxPage > 3 && firstMax > 0) {
            const lastRoot = await page(path + 'trang-' + maxPage + '/');
            const lastMax = collectFrom(lastRoot);
            const total = Math.max(firstMax, lastMax);
            for (let n = 1; n <= total; n++) {
                const id = path + 'chuong-' + n + '/';
                if (!chapters.has(id)) {
                    chapters.set(id, { chapterId: id, sourceManga, title: 'Chương ' + n, chapNum: n, langCode: 'vi' });
                }
            }
        } else {
            for (let pageNumber = 2; pageNumber <= maxPage; pageNumber++) {
                const root = await page(path + 'trang-' + pageNumber + '/');
                const before = chapters.size;
                collectFrom(root);
                if (chapters.size === before) break;
                if (pageNumber < maxPage) await sleepSec(0.15);
            }
        }
        if (!chapters.size) throw new Error('Không tìm thấy danh sách chương');
        const result = Array.from(chapters.values()).sort((a, b) => b.chapNum - a.chapNum);
        chaptersCache.set(path, { ts: Date.now(), items: result });
        return result;
    }
    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const path = local(chapter.chapterId);
        if (!/\/chuong-[a-z0-9-]+\/$/i.test(path)) throw new Error('Invalid TruyenFull chapter URL');
        const root = await page(path);
        const content = find(root, n => attr(n, 'id') === 'chapter-c')[0];
        const body = content ? text(content, true).trim() : '';
        if (!body) throw new Error('Không tìm thấy nội dung chương');
        const paragraphs = body.split(/\n+/).map(s => s.trim()).filter(Boolean)
            .map(s => '<p>' + escapeXml(s) + '</p>').join('');
        return { id: chapter.chapterId, mangaId: chapter.sourceManga.mangaId, type: 'html',
            html: '<html xmlns="http://www.w3.org/1999/xhtml"><head></head><body>' + paragraphs + '</body></html>' };
    }
}
export const TruyenFull = exposeNovelSource(new TruyenFullExtension());
