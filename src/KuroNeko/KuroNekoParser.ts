import {
    Chapter,
    PartialSourceManga,
    SourceManga,
    Tag,
    TagSection,
} from '@paperback/types/lib/compat/0.8';

import type { CheerioAPI } from 'cheerio';
import * as entities from 'entities';

export class Parser {
    private decode(str: string | undefined): string {
        return entities.decodeHTML((str ?? '').trim());
    }

    private normalizeUrl(raw: string | undefined, baseUrl: string): string {
        if (!raw) return '';
        const trimmed = raw.trim();
        if (!trimmed || trimmed.startsWith('data:')) return '';
        const base = baseUrl.replace(/\/+$/, '');
        if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
            return trimmed;
        }
        if (trimmed.startsWith('//')) {
            return `https:${trimmed}`;
        }
        return `${base}/${trimmed.replace(/^\/+/, '')}`;
    }

    private extractMangaSlug(href: string | undefined): string {
        if (!href) return '';
        const match = href.match(/\/truyen\/([^/?#]+)\/?$/i);
        return match ? match[1].trim() : '';
    }

    private parseDateTime(raw: string | undefined): Date {
        if (!raw) return new Date();
        const trimmed = raw.trim();
        // Format: "2026-12-08 22:30:00"
        const isoLike = trimmed.includes(' ') && !trimmed.includes('T')
            ? `${trimmed.replace(' ', 'T')}+07:00`
            : trimmed;
        const parsed = new Date(isoLike);
        return isNaN(parsed.getTime()) ? new Date() : parsed;
    }

    parseCarousel($: CheerioAPI, baseUrl: string): PartialSourceManga[] {
        const items: PartialSourceManga[] = [];
        const seen = new Set<string>();

        $('li.glide__slide').each((_: number, el: any) => {
            const link = $(el).find('a[href*="/truyen/"]').first();
            const slug = this.extractMangaSlug(link.attr('href'));
            if (!slug || seen.has(slug)) return;

            const title = this.decode($(el).find('h2').first().text()) || slug;
            const imgEl = $(el).find('img[alt="Cover image"]').first().length
                ? $(el).find('img[alt="Cover image"]').first()
                : $(el).find('img').first();
            const image = this.normalizeUrl(imgEl.attr('src') || imgEl.attr('data-src'), baseUrl);

            seen.add(slug);
            items.push(App.createPartialSourceManga({
                mangaId: slug,
                image,
                title,
            }));
        });

        return items;
    }

    parseMangaCards($: CheerioAPI, baseUrl: string): PartialSourceManga[] {
        const items: PartialSourceManga[] = [];
        const seen = new Set<string>();

        // Pattern 1: /tim-kiem and "Truyện đề cử" cards -> a.group[href*="/truyen/"]
        $('a.group[href*="/truyen/"]').each((_: number, el: any) => {
            const slug = this.extractMangaSlug($(el).attr('href'));
            if (!slug || seen.has(slug)) return;

            const imgEl = $(el).find('img').first();
            const image = this.normalizeUrl(imgEl.attr('src') || imgEl.attr('data-src'), baseUrl);
            const title = this.decode($(el).find('h1, h6, h2').first().text()) || slug;
            const authorOrSub = this.decode($(el).find('div.flex.justify-between span, [class*="text-main-text/50"] span').first().text());
            const subtitle = authorOrSub && authorOrSub !== 'Unknown' ? authorOrSub : undefined;

            seen.add(slug);
            items.push(App.createPartialSourceManga({
                mangaId: slug,
                image,
                title,
                subtitle,
            }));
        });

        if (items.length > 0) {
            return items;
        }

        // Pattern 2: Homepage "Mới cập nhật" / /danh-sach cards -> img[alt="Cover image"] inside a[href*="/truyen/"]
        $('a[href*="/truyen/"] img[alt="Cover image"]').each((_: number, img: any) => {
            const coverLink = $(img).closest('a[href*="/truyen/"]');
            const slug = this.extractMangaSlug(coverLink.attr('href'));
            if (!slug || seen.has(slug)) return;

            const card = coverLink.parent().parent();
            const image = this.normalizeUrl($(img).attr('src') || $(img).attr('data-src'), baseUrl);
            const title = this.decode(card.find('a[href*="/truyen/"] h6, a[href*="/truyen/"] h1').first().text()) || slug;
            const latestChap = this.decode(card.find(`a[href*="/truyen/${slug}/"]`).first().text());

            seen.add(slug);
            items.push(App.createPartialSourceManga({
                mangaId: slug,
                image,
                title,
                subtitle: latestChap || undefined,
            }));
        });

        return items;
    }

    hasNextPage($: CheerioAPI, currentPage: number): boolean {
        let hasNext = false;
        $('a[href*="page="]').each((_: number, el: any) => {
            const href = $(el).attr('href') ?? '';
            const match = href.match(/[?&]page=(\d+)/);
            if (match && parseInt(match[1], 10) > currentPage) {
                hasNext = true;
                return false;
            }
        });
        return hasNext;
    }

    parseMangaDetails($: CheerioAPI, mangaId: string, baseUrl: string): SourceManga {
        const title = this.decode(
            $('div.title[style*="grid-area: title"] p').first().text()
            || $('div.title p').first().text()
            || $('meta[property="og:title"]').attr('content')
            || mangaId
        );

        const rawImage = $('div[style*="grid-area: art"] img').first().attr('src')
            || $('div.layout-container.manga img[alt="Cover image"]').first().attr('src')
            || $('meta[property="og:image"]').attr('content')
            || '';
        const image = this.normalizeUrl(rawImage, baseUrl);

        const authors: string[] = [];
        $('a[href*="/tac-gia/"]').each((_: number, el: any) => {
            const name = this.decode($(el).text());
            if (name && !authors.includes(name)) authors.push(name);
        });
        const author = authors.join(', ') || 'Đang cập nhật';

        const tags: Tag[] = [];
        const seenTags = new Set<string>();
        $('a[href*="/the-loai/"]').each((_: number, el: any) => {
            const href = $(el).attr('href') ?? '';
            const id = href.split('/the-loai/')[1]?.split(/[?#]/)[0]?.replace(/\/+$/, '') ?? '';
            const label = this.decode($(el).text());
            if (id && label && !seenTags.has(id)) {
                seenTags.add(id);
                tags.push(App.createTag({ id, label }));
            }
        });

        const desc = this.decode(
            $('div[style*="grid-area: description"]').first().text()
            || $('meta[name="description"]').attr('content')
            || $('meta[property="og:description"]').attr('content')
            || ''
        );

        return App.createSourceManga({
            id: mangaId,
            mangaInfo: App.createMangaInfo({
                titles: [title],
                image,
                desc,
                author,
                artist: author,
                status: 'Đang tiến hành',
                tags: tags.length > 0 ? [App.createTagSection({ id: 'genres', label: 'Thể loại', tags })] : [],
            }),
        });
    }

    parseChapters($: CheerioAPI, mangaId: string): Chapter[] {
        const rows = $('.chapter-list > div').toArray();
        const chapters: Chapter[] = [];
        const seen = new Set<string>();

        const elements = rows.length > 0
            ? rows
            : $(`a[href*="/truyen/${mangaId}/"]`).toArray();

        for (let i = 0; i < elements.length; i++) {
            const el = elements[i];
            const link = $(el).is('a') ? $(el) : $(el).find(`a[href*="/truyen/${mangaId}/"]`).first();
            const href = link.attr('href') ?? '';
            const chapSlug = href.split(/[?#]/)[0].replace(/\/+$/, '').split('/').pop() ?? '';
            if (!chapSlug || seen.has(chapSlug)) continue;
            seen.add(chapSlug);

            const name = this.decode(link.attr('title') || link.find('h1').first().text() || link.text()) || chapSlug;
            const numMatch = name.match(/(\d+(?:\.\d+)?)/) || chapSlug.match(/(\d+(?:\.\d+)?)/);
            const chapNum = numMatch ? parseFloat(numMatch[1]) : (elements.length - i);
            const time = this.parseDateTime($(el).find('span.timeago').attr('datetime'));

            chapters.push(App.createChapter({
                id: chapSlug,
                chapNum: isNaN(chapNum) ? (elements.length - i) : chapNum,
                name,
                langCode: '🇻🇳',
                time,
            }));
        }

        return chapters;
    }

    parseChapterDetails($: CheerioAPI, baseUrl: string): string[] {
        const pages: string[] = [];
        const imgs = $('div.max-w-7xl div.text-center img, img.lazy.max-w-full');
        imgs.each((_: number, el: any) => {
            const raw = $(el).attr('src') || $(el).attr('data-src') || $(el).attr('data-original');
            const url = this.normalizeUrl(raw, baseUrl);
            if (url && !pages.includes(url)) {
                pages.push(url);
            }
        });
        return pages;
    }

    parseTags($: CheerioAPI): TagSection[] {
        const tags: Tag[] = [];
        const seen = new Set<string>();

        $('label').each((_: number, el: any) => {
            const clickAttr = $(el).attr('@click') ?? '';
            const match = clickAttr.match(/toggleGenre\(['"](\d+)['"]\)/);
            if (!match) return;
            const id = match[1];
            const label = this.decode($(el).find('span').last().text());
            if (id && label && !seen.has(id)) {
                seen.add(id);
                tags.push(App.createTag({ id, label }));
            }
        });

        return tags.length > 0
            ? [App.createTagSection({ id: 'genres', label: 'Thể loại', tags })]
            : [];
    }
}
