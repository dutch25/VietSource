import { PartialSourceManga } from '@paperback/types/lib/compat/0.8';
import type { CheerioAPI } from 'cheerio';
import * as entities from 'entities';

export function normalizeUrl(raw: string | undefined, baseUrl: string): string {
    if (!raw) return '';
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('data:')) return '';
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        return trimmed;
    }
    if (trimmed.startsWith('//')) {
        return `https:${trimmed}`;
    }
    return `${baseUrl.replace(/\/+$/, '')}/${trimmed.replace(/^\/+/, '')}`;
}

export function decodeHTMLEntity(str: string): string {
    return entities.decodeHTML(str.trim());
}

function parseItemList($: CheerioAPI, selector: string, baseUrl: string): PartialSourceManga[] {
    const manga: PartialSourceManga[] = [];
    const seen = new Set<string>();

    for (const element of $(selector).toArray()) {
        const title = decodeHTMLEntity($('.caption > h3 > a', element).text());
        const rawImg = $('.image-item > a > img', element).attr('data-original')
            || $('.image-item > a > img', element).attr('data-src')
            || $('.image-item > a > img', element).attr('src');
        const image = normalizeUrl(rawImg, baseUrl);
        const rawHref = $('.caption > h3 > a', element).attr('href') || '';
        const mangaId = rawHref.trim() || title;
        const subtitle = decodeHTMLEntity($('ul > li:first-child > a', element).text()) || undefined;

        if (!mangaId || seen.has(mangaId)) continue;
        seen.add(mangaId);
        manga.push(App.createPartialSourceManga({
            mangaId,
            image,
            title: title || mangaId,
            subtitle,
        }));
    }

    return manga;
}

export const parseSearch = ($: CheerioAPI, baseUrl: string): PartialSourceManga[] => {
    return parseItemList($, '.content-search-left > .main-left .item-manga > .item', baseUrl);
};

export const parseViewMore = ($: CheerioAPI, homepageSectionId: string, baseUrl: string): PartialSourceManga[] => {
    switch (homepageSectionId) {
        case 'hot':
            return parseItemList($, '#hot > .body > .main-left .item-manga > .item', baseUrl);
        case 'new_updated':
            return parseItemList($, '#home > .body > .main-left .item-manga > .item', baseUrl);
        case 'boy':
            return parseItemList($, '#male-comics > .body > .main-left .item-manga > .item', baseUrl);
        case 'girl':
            return parseItemList($, '#female-comics > .body > .main-left .item-manga > .item', baseUrl);
        default:
            return [];
    }
};

export const isLastPage = ($: CheerioAPI): boolean => {
    const pages: number[] = [];
    for (const page of $('li', 'ul.pagination').toArray()) {
        const p = Number($('a', page).text().trim());
        if (!isNaN(p)) pages.push(p);
    }
    if (pages.length === 0) return true;
    const lastPage = Math.max(...pages);
    const currentPage = Number($('ul.pagination > li.active').text().trim()) || 1;
    return currentPage >= lastPage;
};
