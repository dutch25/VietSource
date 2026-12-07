import {
    Chapter,
    PartialSourceManga,
    SourceManga,
    Tag,
    TagSection,
} from '@paperback/types';
import type { CheerioAPI } from 'cheerio';

interface BatCaveChapterItem {
    id: number;
    posi: number;
    title: string;
    date: string;
}

interface BatCaveWindowData {
    news_id: number;
    chapters?: BatCaveChapterItem[];
    xhash?: string;
}

interface BatCaveFilterValue {
    id: number;
    value: string;
}

interface BatCaveXFilter {
    filter_items?: {
        p?: { values?: BatCaveFilterValue[] };
        g?: { values?: BatCaveFilterValue[] };
    };
}

export class BatCaveParser {
    private normalizeMangaId(href: string, baseUrl: string): string {
        let path = href.trim();
        if (path.startsWith('http')) {
            path = path.replace(/^https?:\/\/[^/]+/, '');
        }
        return path.replace(/^\/+/, '');
    }

    private posterUrl(mangaId: string, baseUrl: string): string {
        const lastSegment = mangaId.split('/').filter(Boolean).pop() ?? '';
        const numericId = lastSegment.split('-')[0];
        if (/^\d+$/.test(numericId)) {
            return `${baseUrl}/uploads/posts/hd/${numericId}.webp`;
        }
        return `${baseUrl}/templates/batcave/images/no-poster.png`;
    }

    private toAbsoluteUrl(url: string, baseUrl: string): string {
        const trimmed = url.trim();
        if (!trimmed) return '';
        if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
            return trimmed;
        }
        if (trimmed.startsWith('//')) {
            return `https:${trimmed}`;
        }
        return `${baseUrl}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
    }

    parseLatestMangas($: CheerioAPI, baseUrl: string): { items: PartialSourceManga[]; hasNextPage: boolean } {
        const items: PartialSourceManga[] = [];
        const seen = new Set<string>();

        $('#content-load > .latest.grid-item').each((_: number, el: any) => {
            const anchor = $(el).find('.latest__title > a').first();
            const title = anchor.text().trim();
            const href = anchor.attr('href') ?? '';
            if (!title || !href) return;

            const mangaId = this.normalizeMangaId(href, baseUrl);
            if (!mangaId || seen.has(mangaId)) return;
            seen.add(mangaId);

            const subtitle = $(el).find('.latest__chapter, .latest__info').first().text().trim() || undefined;
            const fallbackImg = $(el).find('img').first().attr('data-src') || $(el).find('img').first().attr('src') || '';
            const image = /^\d+$/.test((mangaId.split('/').pop() ?? '').split('-')[0])
                ? this.posterUrl(mangaId, baseUrl)
                : this.toAbsoluteUrl(fallbackImg, baseUrl);

            items.push(
                App.createPartialSourceManga({
                    mangaId,
                    title,
                    image,
                    subtitle,
                })
            );
        });

        const hasNextPage = $('li.pagination a[href]').length > 0;
        return { items, hasNextPage };
    }

    parseSearchMangas($: CheerioAPI, baseUrl: string): { items: PartialSourceManga[]; hasNextPage: boolean } {
        const items: PartialSourceManga[] = [];
        const seen = new Set<string>();

        $('#dle-content > .readed').each((_: number, el: any) => {
            const anchor = $(el).find('.readed__title > a').first();
            const title = anchor.text().trim();
            const href = anchor.attr('href') ?? '';
            if (!title || !href) return;

            const mangaId = this.normalizeMangaId(href, baseUrl);
            if (!mangaId || seen.has(mangaId)) return;
            seen.add(mangaId);

            const fallbackImg = $(el).find('img').first().attr('data-src') || $(el).find('img').first().attr('src') || '';
            const image = /^\d+$/.test((mangaId.split('/').pop() ?? '').split('-')[0])
                ? this.posterUrl(mangaId, baseUrl)
                : this.toAbsoluteUrl(fallbackImg, baseUrl);

            items.push(
                App.createPartialSourceManga({
                    mangaId,
                    title,
                    image,
                })
            );
        });

        const lastPaginationChild = $('div.pagination__pages').children().last();
        const hasNextPage = lastPaginationChild.length > 0 && lastPaginationChild.prop('tagName')?.toLowerCase() === 'a';

        return { items, hasNextPage };
    }

    private getPageListItem($: CheerioAPI, label: string): string {
        let value = '';
        $('.page__list > li').each((_: number, el: any) => {
            if (value) return;
            const divText = $(el).find('> div').first().text().trim();
            if (divText.toLowerCase().includes(label.toLowerCase())) {
                const anchorText = $(el).find('> a').first().text().trim();
                if (anchorText) {
                    value = anchorText;
                } else {
                    const clone = $(el).clone();
                    clone.find('div').remove();
                    value = clone.text().trim();
                }
            }
        });
        return value;
    }

    parseMangaDetails($: CheerioAPI, mangaId: string, baseUrl: string): SourceManga {
        const title = $('header.page__header h1').first().text().trim()
            || $('h1').first().text().trim()
            || mangaId;

        const rawPoster = $('div.page__poster img').first().attr('src')
            || $('div.page__poster img').first().attr('data-src')
            || '';
        const image = rawPoster ? this.toAbsoluteUrl(rawPoster, baseUrl) : this.posterUrl(mangaId, baseUrl);

        const publisher = this.getPageListItem($, 'Publisher');
        const year = this.getPageListItem($, 'Year');
        const bodyDesc = $('div.page__text').first().text().trim();

        const descParts: string[] = [];
        if (publisher || year) {
            descParts.push([publisher, year].filter(Boolean).join(' — '));
        }
        if (bodyDesc) {
            descParts.push(bodyDesc);
        }

        const author = this.getPageListItem($, 'Writer');
        const artist = this.getPageListItem($, 'Artist');
        const releaseType = this.getPageListItem($, 'Release type');

        let status = 'Unknown';
        if (releaseType.toLowerCase().includes('ongoing')) {
            status = 'Ongoing';
        } else if (releaseType.toLowerCase().includes('completed')) {
            status = 'Completed';
        }

        const tags: Tag[] = [];
        $('div.page__tags a').each((_: number, el: any) => {
            const label = $(el).text().trim();
            const href = $(el).attr('href') ?? '';
            const genreMatch = href.match(/g=(\d+)/) || href.match(/\/([^/]+)\/?$/);
            const id = genreMatch ? `g:${genreMatch[1]}` : `tag:${label}`;
            if (label) {
                tags.push(App.createTag({ id, label }));
            }
        });

        return App.createSourceManga({
            id: mangaId,
            mangaInfo: App.createMangaInfo({
                titles: [title],
                image,
                desc: descParts.join('\n\n') || title,
                author,
                artist,
                status,
                tags: tags.length > 0 ? [
                    App.createTagSection({
                        id: 'genres',
                        label: 'Genres',
                        tags,
                    }),
                ] : [],
            }),
        });
    }

    private parseDleDate(dateStr: string): Date | undefined {
        const match = dateStr.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
        if (!match) return undefined;
        const day = parseInt(match[1], 10);
        const month = parseInt(match[2], 10) - 1;
        const year = parseInt(match[3], 10);
        const parsed = new Date(year, month, day);
        return isNaN(parsed.getTime()) ? undefined : parsed;
    }

    parseChapters($: CheerioAPI): Chapter[] {
        let scriptData = '';
        $('script').each((_: number, el: any) => {
            const content = $(el).html() ?? '';
            if (content.includes('window.__DATA__')) {
                scriptData = content;
            }
        });

        if (!scriptData) {
            throw new Error('Chapter data (window.__DATA__) not found');
        }

        const startIdx = scriptData.indexOf('window.__DATA__');
        const eqIdx = scriptData.indexOf('=', startIdx);
        let jsonStr = scriptData.slice(eqIdx + 1).trim();
        const semiIdx = jsonStr.lastIndexOf(';');
        if (semiIdx !== -1) {
            jsonStr = jsonStr.slice(0, semiIdx).trim();
        }

        const data = JSON.parse(jsonStr) as BatCaveWindowData;
        const list = data.chapters ?? [];

        return list.map((chap, idx) => {
            const chapNum = typeof chap.posi === 'number' && !isNaN(chap.posi)
                ? chap.posi
                : idx + 1;

            return App.createChapter({
                id: `${data.news_id}/${chap.id}`,
                chapNum,
                name: chap.title || `Issue #${chapNum}`,
                langCode: '🇺🇸',
                time: chap.date ? this.parseDleDate(chap.date) : undefined,
            });
        });
    }

    parseSearchTags($: CheerioAPI): TagSection[] {
        let scriptData = '';
        $('script').each((_: number, el: any) => {
            const content = $(el).html() ?? '';
            if (content.includes('window.__XFILTER__')) {
                scriptData = content;
            }
        });

        if (!scriptData) return [];

        const startIdx = scriptData.indexOf('window.__XFILTER__');
        const eqIdx = scriptData.indexOf('=', startIdx);
        let jsonStr = scriptData.slice(eqIdx + 1).trim();
        const semiIdx = jsonStr.lastIndexOf(';');
        if (semiIdx !== -1) {
            jsonStr = jsonStr.slice(0, semiIdx).trim();
        }

        const parsed = JSON.parse(jsonStr) as BatCaveXFilter;
        const sections: TagSection[] = [];

        const genres = (parsed.filter_items?.g?.values ?? []).map((item) =>
            App.createTag({ id: `g:${item.id}`, label: item.value })
        );
        if (genres.length > 0) {
            sections.push(App.createTagSection({ id: 'genres', label: 'Genres', tags: genres }));
        }

        const publishers = (parsed.filter_items?.p?.values ?? []).map((item) =>
            App.createTag({ id: `p:${item.id}`, label: item.value })
        );
        if (publishers.length > 0) {
            sections.push(App.createTagSection({ id: 'publishers', label: 'Publishers', tags: publishers }));
        }

        return sections;
    }
}
