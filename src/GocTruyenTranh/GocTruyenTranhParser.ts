import {
    Chapter,
    SourceManga,
    Tag,
    TagSection,
    PartialSourceManga
} from '@paperback/types/lib/compat/0.8';

import type { CheerioAPI } from 'cheerio';
import * as entities from 'entities';

export class Parser {
    protected convertTime(timeAgo: string): Date {
        if (!timeAgo) return new Date();
        let time: Date;
        let trimmed = Number((/\d*/.exec(timeAgo) ?? [])[0]);
        trimmed = (trimmed == 0 && timeAgo.includes('a')) ? 1 : trimmed;
        if (timeAgo.includes('giây') || timeAgo.includes('secs')) {
            time = new Date(Date.now() - trimmed * 1000);
        } else if (timeAgo.includes('phút')) {
            time = new Date(Date.now() - trimmed * 60000);
        } else if (timeAgo.includes('giờ')) {
            time = new Date(Date.now() - trimmed * 3600000);
        } else if (timeAgo.includes('ngày')) {
            time = new Date(Date.now() - trimmed * 86400000);
        } else if (timeAgo.includes('tuần')) {
            time = new Date(Date.now() - trimmed * 86400000 * 7);
        } else if (timeAgo.includes('tháng')) {
            time = new Date(Date.now() - trimmed * 86400000 * 7 * 4);
        } else if (timeAgo.includes('năm')) {
            time = new Date(Date.now() - trimmed * 31556952000);
        } else if (timeAgo.includes(':')) {
            const split = timeAgo.split(' ');
            const H = split[0];
            const D = split[1];
            const fixD = String(D).split('/');
            const finalD = fixD[1] + '/' + fixD[0] + '/' + new Date().getFullYear();
            time = new Date(finalD + ' ' + H);
        } else {
            const split = timeAgo.split('-');
            time = new Date(split[1] + '/' + split[0] + '/' + split[2]);
        }
        return isNaN(time.getTime()) ? new Date() : time;
    }

    private normalizeImageUrl(raw: string | undefined, DOMAIN: string): string {
        if (!raw) return '';
        const trimmed = raw.trim();
        if (!trimmed || trimmed === 'undefined' || trimmed === 'null' || trimmed.startsWith('data:')) return '';
        const full = trimmed.startsWith('http://') || trimmed.startsWith('https://')
            ? trimmed
            : trimmed.startsWith('//')
                ? `https:${trimmed}`
                : `${DOMAIN.replace(/\/+$/, '')}/${trimmed.replace(/^\/+/, '')}`;
        const cleaned = full.replace(/([^:]\/)\/+/g, '$1');
        if (/[^\x00-\x7F]/.test(cleaned) || /\s/.test(cleaned)) {
            return encodeURI(cleaned);
        }
        return cleaned;
    }

    parseMangaDetails($: CheerioAPI, mangaId: string, DOMAIN: string): SourceManga {
        const tags: Tag[] = [];

        $('.group-content a').each((_: any, obj: any) => {
            const label = $('span:nth-child(2)', obj).text().trim() || $(obj).text().trim();
            const id = $(obj).attr('href')?.trim().split('=')[1] ?? label;
            if (label) {
                tags.push(App.createTag({ label, id }));
            }
        });

        const cleanSlug = mangaId.replace(/^https?:\/\/[^/]+\/truyen\//i, '').split('::')[0];
        const titleText = $('.v-card-title').first().text().trim()
            || $('meta[property="og:title"]').attr('content')?.trim()
            || $('h1').first().text().trim()
            || cleanSlug;
        const titles = [this.decodeHTMLEntity(titleText)];

        let author = '';
        let artist = '';
        let status = '';
        $('.information-section > div').each((_: any, obj: any) => {
            const lines = $(obj).text().trim().split('\n').map((s: string) => s.trim()).filter(Boolean);
            switch (lines[0]) {
                case 'Tác giả:':
                    author = lines[1] ?? '';
                    artist = lines[1] ?? '';
                    break;
                case 'Trạng thái:':
                    status = lines[1] ?? '';
                    break;
            }
        });

        const rawImage = $('meta[property="og:image"]').attr('content')
            || $('.v-image > img').first().attr('src')
            || $('.v-image > img').first().attr('data-src')
            || $('.v-image img').first().attr('src')
            || $('.v-img__img').first().attr('src')
            || '';
        const image = this.normalizeImageUrl(rawImage, DOMAIN);

        const desc = this.decodeHTMLEntity(
            $('.v-card-text.pt-1.px-4.pb-4.text-secondary.font-weight-medium').text().trim()
            || $('meta[property="og:description"]').attr('content')?.trim()
            || ''
        );
        const ratingRaw = parseFloat($('.pr-3 > b').text().trim());
        const rating = Number.isNaN(ratingRaw) ? 0 : ratingRaw;

        return App.createSourceManga({
            id: mangaId,
            mangaInfo: App.createMangaInfo({
                titles,
                image,
                desc,
                author,
                artist,
                status,
                rating,
                tags: [App.createTagSection({ id: '0', label: 'genres', tags })]
            })
        });
    }

    parseChapterList(json: any): Chapter[] {
        const chapters: Chapter[] = [];
        const list = json?.result?.chapters ?? [];

        for (const obj of list) {
            const chapNum = parseFloat(obj.numberChapter);
            const id = `chuong-${chapNum}`;
            const timeStr = obj.stringUpdateTime ?? '';
            const time = this.convertTime(timeStr);
            const rawName = (obj.name && obj.name !== 'N/A' && obj.name !== 'null') ? String(obj.name).trim() : '';
            const name = rawName || `Chương ${isNaN(chapNum) ? (obj.numberChapter ?? '') : chapNum}`.trim();
            const group = `${obj.viewCount ?? 0} lượt xem`;
            chapters.push(App.createChapter({
                id,
                chapNum: isNaN(chapNum) ? 0 : chapNum,
                name,
                langCode: '🇻🇳',
                time,
                group
            }));
        }

        return chapters;
    }

    parseChapterDetails(json: any, $: any, DOMAIN: string): string[] {
        const pages: string[] = [];

        if (json == null && $) {
            $('.image-section > .img-block > img, .view-section > .viewer > img').each((_: any, obj: any) => {
                const src = obj.attribs?.['src'] || obj.attribs?.['data-src'];
                if (!src) return;
                const url = this.normalizeImageUrl(src, DOMAIN);
                if (url) pages.push(url);
            });
        } else if (json?.result?.data) {
            for (const img of json.result.data) {
                const url = this.normalizeImageUrl(String(img ?? ''), DOMAIN);
                if (url) pages.push(url);
            }
        }

        return pages;
    }

    parseSearchResults(json: any, DOMAIN: string): PartialSourceManga[] {
        const tiles: PartialSourceManga[] = [];
        const array = json?.result?.data ?? json?.result ?? [];
        for (const obj of array) {
            const title = this.decodeHTMLEntity(obj.name ?? '');
            const latest = Array.isArray(obj.chapterLatest) && obj.chapterLatest.length > 0
                ? `Chương ${obj.chapterLatest[0]}`
                : undefined;
            const image = this.normalizeImageUrl(obj.photo, DOMAIN);
            const mangaId = `${obj.nameEn}::${obj.id}`;
            tiles.push(App.createPartialSourceManga({
                mangaId,
                image,
                title,
                subtitle: latest
            }));
        }

        return tiles;
    }

    parseViewMoreItems(json: any, DOMAIN: string): PartialSourceManga[] {
        const manga: PartialSourceManga[] = [];
        const collectedIds = new Set<string>();
        const array = json?.result?.data ?? [];
        for (const obj of array) {
            const title = this.decodeHTMLEntity(obj.name ?? '');
            const latest = Array.isArray(obj.chapterLatest) && obj.chapterLatest.length > 0
                ? `Chương ${obj.chapterLatest[0]}`
                : undefined;
            const image = this.normalizeImageUrl(obj.photo, DOMAIN);
            const mangaId = `${obj.nameEn}::${obj.id}`;
            if (!collectedIds.has(mangaId)) {
                collectedIds.add(mangaId);
                manga.push(App.createPartialSourceManga({
                    mangaId,
                    image,
                    title,
                    subtitle: latest,
                }));
            }
        }

        return manga;
    }

    parseTags(json: any): TagSection[] {
        const tags: Tag[] = [];
        const list = json?.result ?? [];

        for (const obj of list) {
            const label = obj.name;
            const id = String(obj.id);
            if (label && id) {
                tags.push(App.createTag({ label, id }));
            }
        }

        return [
            App.createTagSection({ id: '0', label: 'Thể loại', tags }),
        ];
    }

    decodeHTMLEntity(str: string): string {
        return entities.decodeHTML(str);
    }
}
