import { DiscoverSectionType, type DiscoverSection, type DiscoverSectionItem, type PagedResults,
    type SearchQuery, type SearchResultItem, type SourceManga } from '@paperback/types';
import { exposeNovelSource, GenreSearchForm, NovelSource } from '../novelCommon';

const lists = [
    { title: 'Đề cử tuần này', path: '/danh-sach/chon-loc' },
    { title: 'Mới cập nhật', path: '/danh-sach/moi-cap-nhat' },
    { title: 'Truyện mới', path: '/danh-sach/moi-dang' },
    { title: 'Đọc nhiều', path: '/bang-xep-hang' },
    { title: 'Xếp hạng đề cử', path: '/bang-xep-hang/de-cu' },
];
const adaptations = [
    ['/truyen/dau-pha-thuong-khung', 'Đấu Phá Thương Khung'],
    ['/truyen/the-gioi-hoan-my', 'Thế Giới Hoàn Mỹ'],
    ['/truyen/linh-vu-thien-ha', 'Linh Vũ Thiên Hạ'],
    ['/truyen/vu-dong-can-khon', 'Vũ Động Càn Khôn'],
    ['/truyen/nguyen-ton', 'Nguyên Tôn'],
    ['/truyen/dai-chua-te', 'Đại Chúa Tể'],
    ['/truyen/nhat-niem-vinh-hang', 'Nhất Niệm Vĩnh Hằng'],
    ['/truyen/gia-thien', 'Già Thiên'],
    ['/truyen/dau-la-dai-luc', 'Đấu La Đại Lục'],
    ['/truyen/muc-than-ky', 'Mục Thần Ký'],
    ['/truyen/bach-luyen-thanh-than', 'Bách Luyện Thành Thần'],
    ['/truyen/toan-chuc-cao-thu', 'Toàn Chức Cao Thủ'],
    ['/truyen/quy-bi-chi-chu', 'Quỷ Bí Chi Chủ'],
];
function coverUrl(value: string): string {
    if (!value.startsWith('https://truyenyy.online/_next/image?')) return value;
    const encoded = value.match(/[?&]url=([^&]+)/)?.[1];
    if (!encoded) return value;
    try {
        const original = decodeURIComponent(encoded);
        return /^https:\/\/cdn\.truyenonl\.net\//i.test(original) ? original : value;
    } catch { return value; }
}
interface Node {
    nodeName?: string;
    value?: string;
    tagName?: string;
    attrs?: { name: string; value: string }[];
    childNodes?: Node[];
    parentNode?: Node;
}
function nodeText(root: Node): string {
    const parts: string[] = [], stack = [root];
    while (stack.length) {
        const node = stack.pop()!;
        if (node.nodeName === '#text') parts.push(node.value ?? '');
        const children = node.childNodes ?? [];
        for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
    }
    return parts.join(' ').replace(/\s+/g, ' ');
}
function metrics(root: Node): Map<string, string> {
    const result = new Map<string, string>(), stack = [root];
    while (stack.length) {
        const node = stack.pop()!;
        const href = node.attrs?.find(a => a.name === 'href')?.value ?? '';
        if (node.tagName === 'a' && /^\/truyen\/[^/]+\/?$/.test(href) && !result.has(href)) {
            let parent = node.parentNode;
            for (let depth = 0; parent && depth < 5; depth++, parent = parent.parentNode) {
                const value = nodeText(parent);
                if (value.length > 1200) break;
                const views = value.match(/[\d.,]+\s*[KMB]?\s*lượt đọc/i)?.[0];
                const chapters = value.match(/\d+(?:[.,]\d+)?\s*chương/i)?.[0];
                const rating = value.match(/(?:★\s*|Điểm\s*)[\d.,]+(?:\s*điểm)?/i)?.[0];
                if (views || chapters || rating) { result.set(href, [views, chapters, rating].filter(Boolean).join(' · ')); break; }
            }
        }
        stack.push(...(node.childNodes ?? []));
    }
    return result;
}
function hasNext(root: Node, href: string): boolean {
    const stack = [root];
    while (stack.length) {
        const node = stack.pop()!;
        if (node.tagName === 'a' && node.attrs?.some(a => a.name === 'href' && a.value === href)) return true;
        stack.push(...(node.childNodes ?? []));
    }
    return false;
}
function findRealCover(root: Node): string {
    const stack = [root];
    while (stack.length) {
        const node = stack.pop()!;
        if (node.tagName === 'img') {
            const alt = node.attrs?.find(a => a.name === 'alt')?.value ?? '';
            const src = node.attrs?.find(a => a.name === 'src')?.value ?? '';
            if (/^Bìa truyện /i.test(alt) && src) {
                const full = src.startsWith('/') ? 'https://truyenyy.online' + src : src;
                return coverUrl(full);
            }
        }
        const children = node.childNodes ?? [];
        for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
    }
    return '';
}

const YY_GENRES: [string, string][] = [
    ['Tiên Hiệp', 'tien-hiep'], ['Huyền Huyễn', 'huyen-huyen'], ['Ngôn Tình', 'ngon-tinh'],
    ['Đô Thị', 'do-thi'], ['Hệ Thống', 'he-thong'], ['Xuyên Không', 'xuyen-khong'], ['Cổ Đại', 'co-dai'],
];

class TruyenYYExtension extends NovelSource {
    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return [
            { id: 'adaptations', title: 'Nguyên tác manhua', type: DiscoverSectionType.simpleCarousel },
            ...lists.map((s, i) => ({
                id: String(i),
                title: s.title,
                type: i === 0 ? DiscoverSectionType.featured : DiscoverSectionType.simpleCarousel,
            })),
            { id: 'genres', title: 'Thể Loại', type: DiscoverSectionType.genres },
        ];
    }
    async getDiscoverSectionItems(section: DiscoverSection, metadata?: unknown): Promise<PagedResults<DiscoverSectionItem>> {
        if (section.id === 'genres') {
            return {
                items: [...YY_GENRES].sort((a, b) => a[0].localeCompare(b[0], 'vi', { sensitivity: 'base' })).map(([name, slug]) => ({
                    type: 'genresCarouselItem' as const,
                    name,
                    searchQuery: { title: '', filters: [{ id: 'genre', value: slug }] },
                })),
            };
        }
        if (section.id === 'adaptations') {
            const books = await Promise.all(adaptations.map(async ([path, title]) => {
                try {
                    const detail = await this.getMangaDetails(path);
                    return { type: 'simpleCarouselItem' as const, mangaId: path, title,
                        imageUrl: coverUrl(detail.mangaInfo.thumbnailUrl) };
                } catch { return undefined; }
            }));
            return { items: books.filter((b): b is NonNullable<typeof b> => !!b) };
        }
        const list = lists[Number(section.id)];
        if (!list) return { items: [] };
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const root = await this.page(list.path + (page > 1 ? '?p=' + page : ''));
        const stats = metrics(root);
        const isFeatured = section.id === '0';
        const items: DiscoverSectionItem[] = this.cards(root).map(x => isFeatured
            ? {
                type: 'featuredCarouselItem' as const, mangaId: x.mangaId, title: x.title, imageUrl: coverUrl(x.imageUrl),
                ...(stats.get(x.mangaId) ? { supertitle: stats.get(x.mangaId) } : {}),
            }
            : {
                type: 'simpleCarouselItem' as const, mangaId: x.mangaId, title: x.title, imageUrl: coverUrl(x.imageUrl),
                subtitle: stats.get(x.mangaId),
            });
        return items.length && hasNext(root, list.path + '?p=' + (page + 1)) ? { items, metadata: page + 1 } : { items };
    }
    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        return new GenreSearchForm(
            YY_GENRES.map(([title, id]) => ({ id, title })),
            typeof query.metadata?.genre === 'string' ? query.metadata.genre : undefined,
        );
    }
    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata: unknown): Promise<PagedResults<SearchResultItem>> {
        const genre = typeof query.metadata?.genre === 'string' ? query.metadata.genre : '';
        if (genre && !query.title?.trim()) {
            const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
            const path = `/the-loai/${genre}` + (page > 1 ? '?p=' + page : '');
            const root = await this.page(path);
            const stats = metrics(root);
            const items = this.cards(root).map(x => ({
                ...x,
                imageUrl: coverUrl(x.imageUrl),
                ...(stats.get(x.mangaId) ? { subtitle: stats.get(x.mangaId) } : {}),
            }));
            return items.length && hasNext(root, `/the-loai/${genre}?p=${page + 1}`) ? { items, metadata: page + 1 } : { items };
        }
        const result = await super.getSearchResults(query, metadata);
        return { ...result, items: result.items.map(x => ({ ...x, imageUrl: coverUrl(x.imageUrl) })) };
    }
    async getMangaDetails(id: string): Promise<SourceManga> {
        const result = await super.getMangaDetails(id);
        let thumbnailUrl = coverUrl(result.mangaInfo.thumbnailUrl);
        try {
            const root = await this.page(id);
            const real = findRealCover(root);
            if (real) thumbnailUrl = real;
        } catch {
            // keep fallback thumbnailUrl
        }
        return { ...result, mangaInfo: { ...result.mangaInfo, thumbnailUrl } };
    }
    async getViewMoreItems(id: string, metadata: unknown): Promise<PagedResults<DiscoverSectionItem>> {
        const section = (await this.getDiscoverSections()).find(s => s.id === id);
        return section ? this.getDiscoverSectionItems(section, metadata) : { items: [] };
    }
}
export const TruyenYY = exposeNovelSource(new TruyenYYExtension({ id: 'TruyenYY', base: 'https://truyenyy.online', kind: 'yy' }));
