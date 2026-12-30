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
import { parseEpub, type EpubChapter } from '../epubParser';
import { exposeNovelSource, GenreSearchForm } from '../novelCommon';

interface GutendexBook {
    id: number;
    title: string;
    authors?: { name: string }[];
    subjects?: string[];
    summaries?: string[];
    formats?: Record<string, string>;
}

const SECTIONS = [
    { id: 'popular', title: 'Kinh điển phổ biến', query: 'sort=popular' },
    { id: 'english', title: 'Văn học tiếng Anh', query: 'languages=en&sort=popular' },
    { id: 'classic', title: 'Tác phẩm kinh điển lâu đời', query: 'sort=ascending' },
];

const epubCache = new Map<string, EpubChapter[]>();
const bookCache = new Map<string, GutendexBook>();

async function fetchJson(url: string): Promise<any> {
    const [res, data] = await Application.scheduleRequest({
        url,
        method: 'GET',
        headers: { Accept: 'application/json' },
    });
    if (res.status < 200 || res.status >= 300) {
        throw new Error(`ProjectGutenberg: HTTP ${res.status}`);
    }
    return JSON.parse(Application.arrayBufferToUTF8String(data));
}

function bookCover(book: GutendexBook): string {
    return book.formats?.['image/jpeg']
        || `https://www.gutenberg.org/cache/epub/${book.id}/pg${book.id}.cover.medium.jpg`;
}

function bookEpubUrl(book: GutendexBook): string {
    const f = book.formats ?? {};
    return f['application/epub+zip']
        || `https://www.gutenberg.org/ebooks/${book.id}.epub.noimages`;
}

async function loadEpubChapters(bookId: string): Promise<EpubChapter[]> {
    const cached = epubCache.get(bookId);
    if (cached) return cached;

    const urls = [
        `https://www.gutenberg.org/ebooks/${bookId}.epub.noimages`,
        `https://www.gutenberg.org/cache/epub/${bookId}/pg${bookId}.epub`,
        `https://www.gutenberg.org/ebooks/${bookId}.epub3.images`,
    ];

    let lastErr: unknown;
    for (const url of urls) {
        try {
            const [res, data] = await Application.scheduleRequest({
                url,
                method: 'GET',
                headers: { Accept: 'application/epub+zip,*/*' },
            });
            if (res.status >= 200 && res.status < 300 && data.byteLength > 200) {
                const parsed = parseEpub(new Uint8Array(data));
                if (parsed.length > 0) {
                    epubCache.set(bookId, parsed);
                    return parsed;
                }
            }
        } catch (err) {
            lastErr = err;
        }
    }
    throw lastErr instanceof Error ? lastErr : new Error('Không tải hoặc giải nén được EPUB');
}

const TOPICS = ['Fiction', 'Science Fiction', 'Mystery', 'Adventure', 'Philosophy', 'History', 'Fantasy'];

class ProjectGutenbergExtension {
    async initialise(): Promise<void> {}

    async getDiscoverSections(): Promise<DiscoverSection[]> {
        return [
            ...SECTIONS.map(({ id, title }) => ({
                id,
                title,
                type: id === 'popular' ? DiscoverSectionType.featured : DiscoverSectionType.simpleCarousel,
            })),
            { id: 'genres', title: 'Chủ Đề', type: DiscoverSectionType.genres },
        ];
    }

    async getDiscoverSectionItems(section: DiscoverSection, metadata?: unknown): Promise<PagedResults<DiscoverSectionItem>> {
        if (section.id === 'genres') {
            return {
                items: [...TOPICS].sort((a, b) => a.localeCompare(b, 'vi', { sensitivity: 'base' })).map(name => ({
                    type: 'genresCarouselItem' as const,
                    name,
                    searchQuery: { title: '', filters: [{ id: 'genre', value: name }] },
                })),
            };
        }
        const entry = SECTIONS.find(s => s.id === section.id);
        if (!entry) return { items: [] };
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const json = await fetchJson(`https://gutendex.com/books/?${entry.query}&page=${page}`);
        const books: GutendexBook[] = (json?.results ?? []).filter((b: GutendexBook) => bookEpubUrl(b));
        for (const b of books) bookCache.set(String(b.id), b);
        const isFeatured = section.id === 'popular';
        const items: DiscoverSectionItem[] = books.map(b => isFeatured
            ? {
                type: 'featuredCarouselItem',
                mangaId: String(b.id),
                title: b.title,
                imageUrl: bookCover(b),
                ...(b.authors?.[0]?.name ? { supertitle: b.authors[0].name } : {}),
            }
            : {
                type: 'simpleCarouselItem',
                mangaId: String(b.id),
                title: b.title,
                imageUrl: bookCover(b),
                ...(b.authors?.[0]?.name ? { subtitle: b.authors[0].name } : {}),
            });
        return json?.next && items.length ? { items, metadata: page + 1 } : { items };
    }

    async getAdvancedSearchForm(query: SearchQuery<Record<string, unknown>>) {
        return new GenreSearchForm(
            TOPICS.map(t => ({ id: t, title: t })),
            typeof query.metadata?.genre === 'string' ? query.metadata.genre : undefined,
        );
    }

    async getSortingOptions(): Promise<{ id: string; label: string }[]> {
        return [
            { id: 'popular', label: 'Phổ biến' },
            { id: 'ascending', label: 'Cổ điển (ID tăng)' },
            { id: 'descending', label: 'Mới thêm' },
        ];
    }

    async getSearchResults(query: SearchQuery<Record<string, unknown>>, metadata?: unknown, sortingOption?: { id: string }): Promise<PagedResults<SearchResultItem>> {
        const page = typeof metadata === 'number' && metadata > 0 ? Math.floor(metadata) : 1;
        const params: string[] = [`page=${page}`];
        if (query.title?.trim()) params.push(`search=${encodeURIComponent(query.title.trim())}`);
        if (typeof query.metadata?.genre === 'string' && query.metadata.genre) {
            params.push(`topic=${encodeURIComponent(query.metadata.genre)}`);
        }
        if (sortingOption?.id) params.push(`sort=${encodeURIComponent(sortingOption.id)}`);
        const json = await fetchJson(`https://gutendex.com/books/?${params.join('&')}`);
        const books: GutendexBook[] = (json?.results ?? []).filter((b: GutendexBook) => bookEpubUrl(b));
        for (const b of books) bookCache.set(String(b.id), b);
        const items: SearchResultItem[] = books.map(b => ({
            mangaId: String(b.id),
            title: b.title,
            imageUrl: bookCover(b),
            ...(b.authors?.[0]?.name ? { subtitle: b.authors[0].name } : {}),
        }));
        return json?.next && items.length ? { items, metadata: page + 1 } : { items };
    }

    async getMangaDetails(id: string): Promise<SourceManga> {
        const bookId = id.replace(/\D+/g, '');
        if (!bookId) throw new Error('Invalid Gutenberg ID');
        const book: GutendexBook = bookCache.get(bookId)
            ?? await fetchJson(`https://gutendex.com/books/${bookId}/`);
        bookCache.set(bookId, book);
        const author = book.authors?.map(a => a.name).join(', ') || 'Unknown';
        const synopsis = book.summaries?.[0] || book.subjects?.slice(0, 6).join(', ') || '';
        return {
            mangaId: bookId,
            mangaInfo: {
                primaryTitle: book.title || `Book #${bookId}`,
                secondaryTitles: [],
                synopsis,
                author,
                artist: author,
                thumbnailUrl: bookCover(book),
                contentRating: ContentRating.EVERYONE,
                contentType: 'novel',
                shareUrl: `https://www.gutenberg.org/ebooks/${bookId}`,
            },
        };
    }

    async getChapters(sourceManga: SourceManga): Promise<Chapter[]> {
        const bookId = sourceManga.mangaId.replace(/\D+/g, '');
        const chapters = await loadEpubChapters(bookId);
        return chapters
            .map((ch) => ({
                chapterId: `${bookId}::${ch.index}`,
                sourceManga,
                title: ch.title,
                chapNum: ch.index,
                langCode: 'en',
            }))
            .reverse();
    }

    async getChapterDetails(chapter: Chapter): Promise<ChapterDetails> {
        const [bookId, idxStr] = chapter.chapterId.split('::');
        const idx = Number(idxStr);
        const chapters = await loadEpubChapters(bookId);
        const target = chapters.find(c => c.index === idx);
        if (!target) throw new Error(`Không tìm thấy chương ${idx} trong EPUB`);
        return {
            id: chapter.chapterId,
            mangaId: chapter.sourceManga.mangaId,
            type: 'html',
            html: target.html,
        };
    }
}

export const ProjectGutenberg = exposeNovelSource(new ProjectGutenbergExtension());
