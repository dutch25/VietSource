import {
    Chapter,
    PartialSourceManga,
    SourceManga,
    Tag,
    TagSection,
} from '@paperback/types/lib/compat/0.8';
import type { CheerioAPI } from 'cheerio';

export class HentaiFoxParser {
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

    parseGalleryList($: CheerioAPI, baseUrl: string): { items: PartialSourceManga[]; hasNextPage: boolean } {
        const items: PartialSourceManga[] = [];
        const seen = new Set<string>();

        $('.thumb').each((_: number, el: any) => {
            const link = $(el).find('h2.g_title a, .inner_thumb a').first();
            const href = link.attr('href') ?? '';
            const idMatch = href.match(/\/gallery\/(\d+)/);
            if (!idMatch) return;

            const mangaId = idMatch[1];
            if (seen.has(mangaId)) return;
            seen.add(mangaId);

            const title = $(el).find('h2.g_title a').first().text().trim()
                || $(el).find('img').first().attr('alt')?.trim()
                || `Gallery ${mangaId}`;

            let rawImg = $(el).find('img').first().attr('data-src')
                || $(el).find('img').first().attr('src')
                || '';
            if (rawImg.startsWith('data:image')) {
                rawImg = $(el).find('img').first().attr('data-src') || '';
            }
            const image = this.toAbsoluteUrl(rawImg, baseUrl);

            const category = $(el).find('.g_cat a').first().text().trim();

            items.push(
                App.createPartialSourceManga({
                    mangaId,
                    title,
                    image,
                    subtitle: category || undefined,
                })
            );
        });

        const nextItem = $('.pagination li.page-item:last-child');
        const hasNextPage = nextItem.length > 0
            && !nextItem.hasClass('disabled')
            && (nextItem.find('a').attr('href') ?? '#') !== '#';

        return { items, hasNextPage };
    }

    parseSidebarList($: CheerioAPI, baseUrl: string, selector = 'a[href*="/gallery/"]'): PartialSourceManga[] {
        const items: PartialSourceManga[] = [];
        const seen = new Set<string>();

        $(selector).each((_: number, el: any) => {
            const href = $(el).attr('href') ?? '';
            const idMatch = href.match(/\/gallery\/(\d+)/);
            if (!idMatch) return;

            const mangaId = idMatch[1];
            if (seen.has(mangaId)) return;
            seen.add(mangaId);

            const imgEl = $(el).find('img').first();
            const title = imgEl.attr('alt')?.trim() || $(el).text().trim() || `Gallery ${mangaId}`;
            let rawImg = imgEl.attr('data-src') || imgEl.attr('src') || '';
            if (rawImg.startsWith('data:image')) {
                rawImg = imgEl.attr('data-src') || '';
            }
            const image = this.toAbsoluteUrl(rawImg, baseUrl);

            items.push(
                App.createPartialSourceManga({
                    mangaId,
                    title,
                    image,
                })
            );
        });

        return items;
    }

    parseMangaDetails($: CheerioAPI, mangaId: string, baseUrl: string): SourceManga {
        const title = $('h1').first().text().replace(/\s+/g, ' ').trim() || `Gallery ${mangaId}`;

        const rawCover = $('.cover img').first().attr('data-src')
            || $('.cover img').first().attr('src')
            || '';
        const image = this.toAbsoluteUrl(rawCover, baseUrl);

        const artistTags: Tag[] = [];
        const otherTags: Tag[] = [];
        const seenTags = new Set<string>();
        const artists: string[] = [];

        $('a[href*="/tag/"], a[href*="/parody/"], a[href*="/artist/"], a[href*="/character/"], a[href*="/group/"], a[href*="/category/"]').each((_: number, el: any) => {
            const href = $(el).attr('href') ?? '';
            const match = href.match(/\/(tag|parody|artist|character|group|category)\/([^/?#]+)/i);
            if (!match) return;

            const type = match[1].toLowerCase();
            const slug = match[2];
            if (slug === 'popular') return;
            const id = `${type}:${slug}`;
            if (seenTags.has(id)) return;
            seenTags.add(id);

            const clone = $(el).clone();
            clone.find('.badge, .t_badge, span').remove();
            const label = clone.text().replace(/\s+\d+$/, '').replace(/\s+/g, ' ').trim();
            if (!label) return;

            const tag = App.createTag({ id, label });
            if (type === 'artist') {
                artists.push(label);
                artistTags.push(tag);
            } else {
                otherTags.push(tag);
            }
        });

        const tags = [...artistTags, ...otherTags];
        const tagSections: TagSection[] = tags.length > 0
            ? [App.createTagSection({ id: 'tags', label: 'Tags', tags })]
            : [];

        return App.createSourceManga({
            id: mangaId,
            mangaInfo: App.createMangaInfo({
                titles: [title],
                image,
                desc: title,
                author: artists.join(', '),
                artist: artists.join(', '),
                status: 'Completed',
                tags: tagSections,
            }),
        });
    }

    parseChapters($: CheerioAPI, mangaId: string): Chapter[] {
        const isVietnamese = $('a[href*="/language/vietnamese"]').length > 0;
        return [
            App.createChapter({
                id: mangaId,
                chapNum: 1,
                name: 'Chapter 1',
                langCode: isVietnamese ? '🇻🇳' : '🇬🇧',
            }),
        ];
    }

    private extFromCode(code: string): string {
        switch (code.trim().toLowerCase()) {
            case 'p': return 'png';
            case 'g': return 'gif';
            case 'w': return 'webp';
            case 'j':
            default:
                return 'jpg';
        }
    }

    parseChapterPages($: CheerioAPI, baseUrl: string): string[] {
        const rawCover = $('.cover img').first().attr('data-src')
            || $('.cover img').first().attr('src')
            || '';
        const coverUrl = this.toAbsoluteUrl(rawCover, baseUrl);
        const lastSlash = coverUrl.lastIndexOf('/');
        if (lastSlash === -1) return [];
        const baseDir = coverUrl.slice(0, lastSlash);

        let gThRaw = '';
        $('script').each((_: number, el: any) => {
            if (gThRaw) return;
            const content = $(el).html() || $(el).text() || '';
            if (content.includes('g_th')) {
                const match = content.match(/g_th\s*=\s*\$\.parseJSON\(\s*'([^']+)'\s*\)/);
                if (match) gThRaw = match[1];
            }
        });

        if (!gThRaw) return [];

        const gThObj = JSON.parse(gThRaw) as Record<string, string>;
        const entries = Object.entries(gThObj).sort((a, b) => Number(a[0]) - Number(b[0]));

        return entries.map(([pageNum, info]) => {
            const extCode = (info || 'j').split(',')[0];
            return `${baseDir}/${pageNum}.${this.extFromCode(extCode)}`;
        });
    }

    parseSearchTags($: CheerioAPI): TagSection[] {
        const tags: Tag[] = [];
        const seen = new Set<string>();

        $('a[href*="/tag/"]').each((_: number, el: any) => {
            const href = $(el).attr('href') ?? '';
            const match = href.match(/\/tag\/([^/?#]+)/i);
            if (!match) return;
            const slug = match[1];
            if (slug === 'popular') return;
            const id = `tag:${slug}`;
            if (seen.has(id)) return;

            const clone = $(el).clone();
            clone.find('.badge, .t_badge, span').remove();
            const label = clone.text().replace(/\s+\d+$/, '').replace(/\s+/g, ' ').trim();
            if (!label) return;

            seen.add(id);
            tags.push(App.createTag({ id, label }));
        });

        return tags.length > 0
            ? [App.createTagSection({ id: 'tags', label: 'Popular Tags', tags })]
            : [];
    }
}
