import {
    Chapter,
    PartialSourceManga,
    SourceManga,
    Tag,
    TagSection,
} from '@paperback/types/lib/compat/0.8';
import type { CheerioAPI } from 'cheerio';

export class BaoTangTruyenParser {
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

    private extractMangaId(href: string): string {
        const match = href.match(/\/truyen-tranh\/([^/?#]+)/i);
        return match ? match[1] : '';
    }

    parseFeatured($: CheerioAPI, baseUrl: string): PartialSourceManga[] {
        const items: PartialSourceManga[] = [];
        const seen = new Set<string>();

        $('.items-slide .item').each((_: number, el: any) => {
            const link = $(el).find('h3 a, a').first();
            const href = link.attr('href') ?? '';
            const mangaId = this.extractMangaId(href);
            if (!mangaId || seen.has(mangaId)) return;

            const title = $(el).find('h3 a').first().text().trim()
                || $(el).find('img').first().attr('alt')?.trim()
                || mangaId;

            const rawImg = $(el).find('img').first().attr('data-original')
                || $(el).find('img').first().attr('data-src')
                || $(el).find('img').first().attr('src')
                || '';
            const image = this.toAbsoluteUrl(rawImg, baseUrl);
            const subtitle = $(el).find('.slide-caption > a').first().text().trim() || undefined;

            seen.add(mangaId);
            items.push(
                App.createPartialSourceManga({
                    mangaId,
                    title,
                    image,
                    subtitle,
                })
            );
        });

        return items;
    }

    parseMangaList($: CheerioAPI, baseUrl: string): PartialSourceManga[] {
        const items: PartialSourceManga[] = [];
        const seen = new Set<string>();

        $('.items .item').each((_: number, el: any) => {
            const link = $(el).find('h3 a, .image a').first();
            const href = link.attr('href') ?? '';
            const mangaId = this.extractMangaId(href);
            if (!mangaId || seen.has(mangaId)) return;

            const title = $(el).find('h3 a').first().text().trim()
                || $(el).find('img').first().attr('alt')?.trim()
                || mangaId;

            const rawImg = $(el).find('img').first().attr('data-original')
                || $(el).find('img').first().attr('data-src')
                || $(el).find('img').first().attr('src')
                || '';
            const image = this.toAbsoluteUrl(rawImg, baseUrl);
            const subtitle = $(el).find('ul.comic-item li.chapter a').first().text().trim() || undefined;

            seen.add(mangaId);
            items.push(
                App.createPartialSourceManga({
                    mangaId,
                    title,
                    image,
                    subtitle,
                })
            );
        });

        return items;
    }

    isLastPage($: CheerioAPI): boolean {
        const pagination = $('ul.pagination');
        if (pagination.length === 0) return true;
        const lastLi = pagination.find('li.page-item').last();
        if (lastLi.hasClass('disabled') || lastLi.hasClass('active')) {
            return true;
        }
        return lastLi.find('a').length === 0;
    }

    parseMangaDetails($: CheerioAPI, mangaId: string, baseUrl: string): SourceManga {
        const title = $('h1.title-detail, h1').first().text().replace(/\s+/g, ' ').trim() || mangaId;

        const rawImg = $('.detail-info .col-image img, .col-image img').first().attr('data-original')
            || $('.detail-info .col-image img, .col-image img').first().attr('src')
            || '';
        const image = this.toAbsoluteUrl(rawImg, baseUrl);

        const author = $('.author .col-xs-8').first().text().replace(/\s+/g, ' ').trim();
        const statusText = $('.status .col-xs-8').first().text().replace(/\s+/g, ' ').trim();
        const desc = ($('.detail-content .summary').first().text() || $('.detail-content p').first().text() || '')
            .replace(/\s+/g, ' ')
            .trim();

        const tags: Tag[] = [];
        $('.kind .col-xs-8 a').each((_: number, el: any) => {
            const label = $(el).text().trim();
            const href = $(el).attr('href') ?? '';
            const match = href.match(/\/tim-truyen\/([^/?#]+)/i);
            const id = match ? match[1] : label.toLowerCase();
            if (label) {
                tags.push(App.createTag({ id, label }));
            }
        });

        return App.createSourceManga({
            id: mangaId,
            mangaInfo: App.createMangaInfo({
                titles: [title],
                image,
                desc: desc || title,
                author: author && author !== 'Đang cập nhật' ? author : '',
                artist: '',
                status: statusText || 'Đang tiến hành',
                tags: tags.length > 0 ? [
                    App.createTagSection({
                        id: 'genres',
                        label: 'Thể loại',
                        tags,
                    }),
                ] : [],
            }),
        });
    }

    private parseRelativeTime(timeStr: string): Date | undefined {
        const str = timeStr.trim().toLowerCase();
        if (!str) return undefined;

        const now = Date.now();
        const numMatch = str.match(/(\d+)/);
        if (numMatch) {
            const val = parseInt(numMatch[1], 10);
            if (str.includes('giây')) return new Date(now - val * 1000);
            if (str.includes('phút')) return new Date(now - val * 60 * 1000);
            if (str.includes('giờ')) return new Date(now - val * 3600 * 1000);
            if (str.includes('ngày')) return new Date(now - val * 86400 * 1000);
            if (str.includes('tuần')) return new Date(now - val * 7 * 86400 * 1000);
            if (str.includes('tháng')) return new Date(now - val * 30 * 86400 * 1000);
            if (str.includes('năm')) return new Date(now - val * 365 * 86400 * 1000);
        }

        const dateMatch = str.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
        if (dateMatch) {
            const day = parseInt(dateMatch[1], 10);
            const month = parseInt(dateMatch[2], 10) - 1;
            let year = parseInt(dateMatch[3], 10);
            if (year < 100) year += 2000;
            const parsed = new Date(year, month, day);
            if (!isNaN(parsed.getTime())) return parsed;
        }

        return undefined;
    }

    parseChapters($: CheerioAPI, mangaId: string): Chapter[] {
        const chapters: Chapter[] = [];
        const seen = new Set<string>();

        $('#nt_listchapter ul li.row, .list-chapter ul li.row').each((_: number, el: any) => {
            const link = $(el).find('a').first();
            const href = link.attr('href') ?? '';
            if (!href) return;

            const parts = href.split('/').filter(Boolean);
            const chapSlug = parts.pop() ?? '';
            if (!chapSlug || seen.has(chapSlug)) return;

            const name = link.text().replace(/\s+/g, ' ').trim() || chapSlug;
            const numMatch = name.match(/(\d+(?:\.\d+)?)/) || chapSlug.match(/(\d+(?:\.\d+)?)/);
            const chapNum = numMatch ? parseFloat(numMatch[1]) : 0;

            const timeText = $(el).find('.col-xs-4').first().text().trim();
            const time = this.parseRelativeTime(timeText);

            seen.add(chapSlug);
            chapters.push(
                App.createChapter({
                    id: chapSlug,
                    chapNum: isNaN(chapNum) ? 0 : chapNum,
                    name,
                    langCode: '🇻🇳',
                    time,
                })
            );
        });

        return chapters;
    }

    parseChapterDetails($: CheerioAPI, baseUrl: string): string[] {
        const pages: string[] = [];
        const seen = new Set<string>();

        $('.reading-detail .page-chapter img').each((_: number, el: any) => {
            const rawSrc = $(el).attr('data-original')
                || $(el).attr('data-src')
                || $(el).attr('src')
                || '';
            const url = this.toAbsoluteUrl(rawSrc, baseUrl);
            if (url && !url.startsWith('data:image') && !seen.has(url)) {
                seen.add(url);
                pages.push(url);
            }
        });

        return pages;
    }

    parseSearchTags($: CheerioAPI): TagSection[] {
        const tags: Tag[] = [];
        const seen = new Set<string>();

        $('.genres a, .dropdown-genres a').each((_: number, el: any) => {
            const href = $(el).attr('href') ?? '';
            const match = href.match(/\/tim-truyen\/([^/?#]+)/i);
            const label = $(el).text().trim();
            if (!match || !label || seen.has(match[1])) return;
            seen.add(match[1]);
            tags.push(App.createTag({ id: match[1], label }));
        });

        return tags.length > 0 ? [
            App.createTagSection({
                id: 'genres',
                label: 'Thể loại',
                tags,
            }),
        ] : [];
    }
}
