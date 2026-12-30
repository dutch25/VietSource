import {
    Chapter,
    PartialSourceManga,
    SourceManga,
    Tag,
    TagSection,
} from '@paperback/types/lib/compat/0.8'

import { CheerioAPI } from 'cheerio'

export class Parser {

    parseHomePage($: CheerioAPI): PartialSourceManga[] {
        const cards = $('a[href*="/truyen-hentai/"], a[href^="/manga/"]')
        const imageMap = this.buildImageMap($)
        return this.parseCards($, cards, imageMap)
    }

    parseSection($: CheerioAPI, sectionTitle: string): PartialSourceManga[] {
        const header = $('h2').filter((_, el) => $(el).text().trim().toLowerCase().includes(sectionTitle.toLowerCase()))
        if (header.length === 0) return []

        const imageMap = this.buildImageMap($)

        let current = header
        for (let i = 0; i < 5; i++) {
            const next = current.next()
            if (next.length > 0) {
                const cards = next.find('a[href*="/truyen-hentai/"], a[href^="/manga/"]')
                if (cards.length > 0) {
                    return this.parseCards($, cards, imageMap)
                }
            }

            const parentNext = current.parent().next()
            if (parentNext.length > 0) {
                const cards = parentNext.find('a[href*="/truyen-hentai/"], a[href^="/manga/"]')
                if (cards.length > 0) {
                    return this.parseCards($, cards, imageMap)
                }
            }
            current = current.parent()
        }
        return []
    }

    parseCards($: CheerioAPI, cardsEl: any, imageMap: Map<string, string>): PartialSourceManga[] {
        const results: PartialSourceManga[] = []
        cardsEl.each((_: any, el: any) => {
            const href = $(el).attr('href')
            if (!href) return
            const parts = href.split('/').filter(Boolean)
            if (parts.length < 2) return // /truyen-hentai/{slug} or /manga/{slug}

            const prefix = parts[0]
            if (prefix !== 'truyen-hentai' && prefix !== 'manga') return

            const slug = parts[1].trim()
            if (slug === 'manage') return

            // 1. Heading element (e.g. h2 in search page)
            const heading = $(el).find('h1, h2, h3, h4').first()
            let title = heading.attr('title') || heading.text().trim()

            // 2. Element with line-clamp-2 (used in homepage & leaderboard cards)
            if (!title) {
                const lineClamp = $(el).find('.line-clamp-2').first()
                title = lineClamp.attr('title') || lineClamp.text().trim()
            }

            // 3. Image alt attribute
            if (!title) {
                const imgAlt = $(el).find('img').first().attr('alt')?.trim()
                if (imgAlt) title = imgAlt
            }

            // 4. Card link attribute
            if (!title) {
                title = $(el).attr('title')?.trim() || $(el).attr('aria-label')?.trim() || ''
            }

            // 5. Fallback formatting slug if title still missing
            if (!title) {
                title = slug.replace(/[-_]+/g, ' ').replace(/\b\w/g, l => l.toUpperCase())
            }

            title = title.replace(/\s+/g, ' ').trim()

            // Extract subtitle (chapter badge, e.g. "Part 3", "Chap 12", "Oneshot")
            let subtitle: string | undefined = undefined
            const badgeEl = $(el).find('div[style*="aspect-ratio"] span.truncate, div[style*="aspect-ratio"] span[class*="rounded-full"], .aspect-\\[3\\/4\\] span.truncate, .aspect-\\[3\\/4\\] span[class*="rounded-full"]').first()
            if (badgeEl.length > 0) {
                const badgeText = (badgeEl.attr('title') || badgeEl.text()).trim()
                if (badgeText && badgeText !== title) {
                    subtitle = badgeText
                }
            } else {
                const chapCount = $(el).find('.text-txt-secondary span').first().text().trim()
                if (chapCount && chapCount.includes('chương')) {
                    subtitle = chapCount
                }
            }

            const img = $(el).find('img').first()
            let image = img.attr('src') ?? img.attr('data-src') ?? ''

            if (!image) {
                image = imageMap.get(slug) ?? ''
            }
            
            if (!image) {
                image = 'https://via.placeholder.com/320x424.png?text=No+Image'
            }

            if (slug && title) {
                try {
                    results.push(App.createPartialSourceManga({
                        mangaId: slug,
                        title,
                        image,
                        subtitle
                    }))
                } catch(e) {}
            }
        })
        return this.deduplicate(results)
    }

    parseMangaDetails($: CheerioAPI, mangaId: string): SourceManga {
        const title = $('h1').first().text().trim()
            || $('meta[property="og:title"]').attr('content')?.split('|')[0].trim()
            || mangaId
        const rawImage = $('meta[property="og:image"]').attr('content')?.trim() ?? ''
        const desc = $('meta[property="og:description"]').attr('content')?.trim() ?? ''

        const authors: Tag[] = []
        $('a[href^="/tac-gia/"], a[href^="/authors/"]').each((_: any, el: any) => {
            if (el.parent && el.parent.name === 'li') return
            const href = $(el).attr('href') ?? ''
            const authorId = href.replace(/^\/(?:tac-gia|authors)\//, '').trim()
            const label = $(el).find('span').first().text().trim() || $(el).text().trim()
            if (authorId && label) {
                authors.push(App.createTag({ id: 'author:' + authorId, label }))
            }
        })

        const genres: Tag[] = []
        $('a[href^="/the-loai/"], a[href^="/genres/"]').each((_: any, el: any) => {
            if (el.parent && el.parent.name === 'li') return
            const href = $(el).attr('href') ?? ''
            const genreId = href.replace(/^\/(?:the-loai|genres)\//, '').trim()
            const label = $(el).text().trim()
            if (genreId && label) {
                genres.push(App.createTag({ id: genreId, label }))
            }
        })

        const tagSections: TagSection[] = []
        const combinedTags: Tag[] = []
        
        if (authors.length > 0) {
            combinedTags.push(...authors)
        }
        if (genres.length > 0) {
            combinedTags.push(...genres)
        }
        
        if (combinedTags.length > 0) {
            tagSections.push(App.createTagSection({ id: 'genres', label: 'Thể Loại', tags: combinedTags }))
        }

        const authorName = authors.length > 0 ? authors[0].label : ''

        return App.createSourceManga({
            id: mangaId,
            mangaInfo: App.createMangaInfo({
                titles: [title],
                image: rawImage,
                desc,
                author: authorName,
                artist: authorName,
                status: '',
                tags: tagSections
            }),
        })
    }

    parseChapters($: CheerioAPI, mangaId?: string): Chapter[] {
        const raw: Array<{ id: string; title: string; time: Date; parsedNum: number | null }> = []
        const seen = new Set<string>()

        const scoped = mangaId
            ? $(`div.overflow-y-auto.divide-y a[href*="/${mangaId}/"]`)
            : $('div.overflow-y-auto.divide-y a[href*="/truyen-hentai/"], div.overflow-y-auto.divide-y a[href*="/manga/"]')

        const links = scoped.length > 0
            ? scoped
            : $(mangaId
                ? `a[href*="/${mangaId}/"]`
                : 'div.divide-y a[href*="/truyen-hentai/"], div.divide-y a[href*="/manga/"], a[href*="/truyen-hentai/"], a[href*="/manga/"]')

        links.each((_: any, el: any) => {
            const href = $(el).attr('href') ?? ''
            const parts = href.split('/').filter(Boolean)
            if (parts.length < 3) return // [prefix, mangaId, chapterId]

            const prefix = parts[0]
            if (prefix !== 'truyen-hentai' && prefix !== 'manga') return

            const chapterId = parts[2].split('?')[0].split('#')[0]
            if (!chapterId || seen.has(chapterId)) return

            const titleSpan = $(el).find('.text-txt-primary, span[style*="line-clamp"], h3, h4').first()
            const title = (titleSpan.text().trim() || $(el).text().trim() || `Chapter ${chapterId}`).replace(/\s+/g, ' ')

            const lowerTitle = title.toLowerCase()
            if (lowerTitle.startsWith('đọc ') || lowerTitle.includes('từ đầu') || lowerTitle.includes('mới nhất') || lowerTitle.includes('đọc tiếp')) {
                return
            }

            const timeStr = $(el).find('time').first().attr('dateTime') ?? $(el).find('time').first().attr('datetime') ?? ''
            const time = timeStr ? new Date(timeStr) : new Date()

            const chapNumMatch =
                chapterId.match(/(?:chap|chapter|chuong|part|phan|tap|ep)[-_]?([\d.]+)/i) ||
                title.match(/(?:chap|chapter|chuong|part|phan|tap|ep)\.?\s*([\d.]+)/i)
            const parsedNum = chapNumMatch ? parseFloat(chapNumMatch[1]) : null

            seen.add(chapterId)
            raw.push({
                id: chapterId,
                title,
                time: isNaN(time.getTime()) ? new Date() : time,
                parsedNum: parsedNum !== null && !isNaN(parsedNum) ? parsedNum : null,
            })
        })

        // vinahentai.love renders chapters newest-first in the DOM.
        // Assign fallback chapNum and sortingIndex from oldest (0 / 1) to newest (N-1 / N).
        const total = raw.length
        return raw.map((item, idx) => {
            const ascIdx = total - 1 - idx
            const chapNum = item.parsedNum !== null ? item.parsedNum : ascIdx + 1
            return {
                ...App.createChapter({
                    id: item.id,
                    chapNum,
                    name: item.title,
                    time: item.time,
                }),
                sortingIndex: ascIdx,
            } as Chapter
        })
    }

    parseChapterPages($: CheerioAPI): string[] {
        const html = $.html()
        // Support any CDN hosting /manga-images/ (e.g. cdn.vinahentai.vip, cdn.hentaivnreal.com, etc.)
        const regex = /https:\/\/[^\s"'\\]+\/manga-images\/[^\s"'\\]+\.(webp|jpg|jpeg|png|gif)/g
        const matches = html.match(regex) ?? []

        const pages: string[] = []
        const seen = new Set<string>()
        for (const url of matches) {
            if (!seen.has(url)) {
                seen.add(url)
                pages.push(url)
            }
        }

        // Fallback: search reader img tags if regex found nothing
        if (pages.length === 0) {
            $('img').each((_: any, el: any) => {
                const src = $(el).attr('src') || $(el).attr('data-src') || ''
                if (src && /^https?:\/\//i.test(src) && !src.includes('logo') && !src.includes('avatar') && !src.includes('icon') && !src.includes('data:image')) {
                    if (!seen.has(src)) {
                        seen.add(src)
                        pages.push(src)
                    }
                }
            })
        }

        return pages
    }

    private buildImageMap($: CheerioAPI): Map<string, string> {
        const imageMap = new Map<string, string>()
        const html = $.html()
        
        const regex = /"([^"]+)"|\\"([^"]+)\\"/g;
        const tokens: string[] = [];
        let match;
        while ((match = regex.exec(html)) !== null) {
            tokens.push(match[1] ?? match[2] ?? '');
        }
        
        for (let i = 0; i < tokens.length; i++) {
            const part = tokens[i]
            if (part && /^https:\/\/[a-z0-9-]+\.vinahentai\.[a-z]+\/[^\s"'\\]+\.(webp|jpg|jpeg|png)$/.test(part)) {
                for (let j = 1; j <= 20; j++) {
                    const prev = tokens[i - j]
                    if (prev && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(prev) && prev.length > 3 && prev.length < 100) {
                        imageMap.set(prev, part)
                        break
                    }
                }
            }
        }
        return imageMap
    }

    getSearchTags(): TagSection[] {
        const genres: Array<[string, string]> = [
            ['3d-hentai', '3D Hentai'], ['action', 'Action'], ['adult', 'Adult'],
            ['adventure', 'Adventure'], ['ahegao', 'Ahegao'], ['anal', 'Anal'],
            ['angel', 'Angel'], ['anh-dong', 'Ảnh động'], ['animal', 'Animal'],
            ['animal-girl', 'Animal Girl'], ['ao-dai', 'Áo dài'], ['apron', 'Apron'],
            ['artist-cg', 'Artist CG'], ['based-game', 'Based Game'], ['bdsm', 'BDSM'],
            ['big-ass', 'Big Ass'], ['big-boobs', 'Big Boobs'], ['big-penis', 'Big Penis'],
            ['bikini', 'Bikini'], ['blindfold', 'Blindfold'], ['black-skin', 'Black Skin'],
            ['blackmail', 'Blackmail'], ['blowjobs', 'BlowJobs'], ['body-swap', 'Body Swap'],
            ['bodysuit', 'Bodysuit'], ['bondage', 'Bondage'], ['breastjobs', 'BreastJobs'],
            ['brocon', 'Brocon'], ['brother', 'Brother'], ['business-suit', 'Business Suit'],
            ['che-it', 'Che ít'], ['che-nhieu', 'Che nhiều'], ['cheating', 'Cheating'],
            ['chikan', 'Chikan'], ['chinese-dress', 'Chinese Dress'], ['co-che', 'Có che'],
            ['comedy', 'Comedy'], ['comic', 'Comic'], ['condom', 'Condom'],
            ['cosplay', 'Cosplay'], ['cousin', 'Cousin'], ['crotch-tattoo', 'Crotch Tattoo'],
            ['cunnilingus', 'Cunnilingus'], ['dark-skin', 'Dark Skin'], ['daughter', 'Daughter'],
            ['deepthroat', 'Deepthroat'], ['demon', 'Demon'], ['demongirl', 'DemonGirl'],
            ['devil', 'Devil'], ['devilgirl', 'DevilGirl'], ['dirty', 'Dirty'],
            ['dirtyoldman', 'DirtyOldMan'], ['double-penetration', 'Double Penetration'],
            ['doujinshi', 'Doujinshi'], ['drama', 'Drama'], ['drug', 'Drug'],
            ['ecchi', 'Ecchi'], ['elf', 'Elf'], ['fantasy', 'Fantasy'],
            ['father', 'Father'], ['femdom', 'Femdom'], ['footjob', 'Footjob'],
            ['full-color', 'Full Color'], ['furry', 'Furry'], ['futanari', 'Futanari'],
            ['gangbang', 'Gangbang'], ['ghost', 'Ghost'], ['glasses', 'Glasses'],
            ['gothic-lolita', 'Gothic Lolita'], ['guro', 'Guro'], ['handjob', 'Handjob'],
            ['harem', 'Harem'], ['horror', 'Horror'], ['housewife', 'Housewife'],
            ['idol', 'Idol'], ['incest', 'Incest'], ['isekai', 'Isekai'],
            ['hentai-khong-che', 'Không che'], ['kimono', 'Kimono'], ['maids', 'Maids'],
            ['manhua', 'Manhua'], ['manhwa', 'Manhwa'], ['milf', 'Milf'],
            ['mind-break', 'Mind Break'], ['mind-control', 'Mind Control'], ['monster', 'Monster'],
            ['mother', 'Mother'], ['nakadashi', 'Nakadashi'], ['netori', 'Netori'],
            ['ntr', 'NTR'], ['nun', 'Nun'], ['nurse', 'Nurse'],
            ['oneshot', 'Oneshot'], ['pregnant', 'Pregnant'], ['princess', 'Princess'],
            ['rape', 'Rape'], ['romance', 'Romance'], ['school-uniform', 'School uniform'],
            ['schoolgirl', 'SchoolGirl'], ['sex-toys', 'Sex Toys'], ['shota', 'Shota'],
            ['siscon', 'Siscon'], ['sister', 'Sister'], ['slave', 'Slave'],
            ['sleeping', 'Sleeping'], ['small-boobs', 'Small Boobs'], ['soft-incest', 'Soft Incest'],
            ['son', 'Son'], ['sport', 'Sport'], ['squirting', 'Squirting'],
            ['stockings', 'Stockings'], ['swimsuit', 'Swimsuit'], ['teacher', 'Teacher'],
            ['tentacles', 'Tentacles'], ['time-stop', 'Time Stop'], ['tomboy', 'Tomboy'],
            ['truyen-viet', 'Truyện Việt'], ['tsundere', 'Tsundere'], ['twins', 'Twins'],
            ['underwater', 'Underwater'], ['vanilla', 'Vanilla'], ['virgin', 'Virgin'],
            ['webtoon', 'Webtoon'], ['x-ray', 'X-ray'], ['yandere', 'Yandere'],
            ['yaoi', 'Yaoi'], ['yuri', 'Yuri'], ['beach', 'Beach'],
            ['creampie', 'Creampie'], ['fingering', 'Fingering'], ['gender-bender', 'Gender Bender'],
            ['group', 'Group'], ['lingerie', 'Lingerie'], ['masturbation', 'Masturbation'],
            ['series', 'Series'], ['short', 'Short'], ['succubus', 'Succubus'],
            ['supernatural', 'Supernatural'], ['threesome', 'Threesome'], ['insect', 'Insect'],
            ['lolicon', 'Lolicon']
        ]

        const tags = genres.map(([id, label]) => App.createTag({ id, label }))
        return [App.createTagSection({ id: 'genre', label: 'Thể Loại', tags })]
    }

    deduplicate(items: PartialSourceManga[]): PartialSourceManga[] {
        const seen = new Set<string>()
        return items.filter(item => {
            if (seen.has(item.mangaId)) return false
            seen.add(item.mangaId)
            return true
        })
    }

    isLastPage($: CheerioAPI, currentPage: number = 1): boolean {
        let isLast = true;
        let hasPagination = false;

        $('a').each((_, el) => {
            const href = $(el).attr('href') || '';
            if (href.includes('page=')) {
                hasPagination = true;
            }
        });

        $('button').each((_, el) => {
            const text = $(el).text().trim().toLowerCase();
            if (text === 'cuối' || text === 'tiếp' || text === 'sau' || text === '>') {
                hasPagination = true;
            }
            if (text === String(currentPage + 1)) {
                hasPagination = true;
            }
        });

        if (hasPagination) {
            $('a').each((_, el) => {
                const text = $(el).text().trim().toLowerCase();
                const href = $(el).attr('href') || '';
                const rel = $(el).attr('rel') || '';
                if (href.includes('page=')) {
                    if (text.includes('sau') || text.includes('next') || text.includes('»') || text.includes('>') || rel === 'next') {
                        isLast = false;
                    }
                    if (href.includes(`page=${currentPage + 1}`)) {
                        isLast = false;
                    }
                }
            });

            $('button').each((_, el) => {
                const text = $(el).text().trim().toLowerCase();
                if (text === 'cuối' || text === 'tiếp' || text === 'sau' || text === '>') {
                    isLast = false;
                }
                if (text === String(currentPage + 1)) {
                    isLast = false;
                }
            });
        } else {
            isLast = true;
        }

        return isLast;
    }

    parseGenrePage($: CheerioAPI): PartialSourceManga[] {
        const manga = this.parseHomePage($)
        const genresMap = this.extractMangaGenresMap($)
        return manga.filter(m => {
            const genres = genresMap.get(m.mangaId)
            if (genres) {
                return !genres.includes('yaoi') && !genres.includes('furry')
            }
            return true
        })
    }

    private extractMangaGenresMap($: CheerioAPI): Map<string, string[]> {
        const genresMap = new Map<string, string[]>()
        try {
            const html = $.html()
            const regex = /streamController\.enqueue\("([\s\S]*?)"\)/g
            let match
            let concatenated = ''
            while ((match = regex.exec(html)) !== null) {
                concatenated += match[1]
            }

            if (!concatenated) return genresMap

            const safeLiteral = concatenated.replace(/\r/g, '\\r').replace(/\n/g, '\\n')
            const decodedStr = JSON.parse('"' + safeLiteral + '"')
            const parsed = JSON.parse(decodedStr)

            if (!Array.isArray(parsed)) return genresMap

            const cache = new Map<number, any>()

            const resolve = (idx: any): any => {
                if (idx === null || idx === undefined) return idx
                if (typeof idx !== 'number') return idx

                if (cache.has(idx)) return cache.get(idx)
                cache.set(idx, null)

                const raw = parsed[idx]
                if (raw === null || raw === undefined || typeof raw !== 'object') {
                    cache.set(idx, raw)
                    return raw
                }

                if (Array.isArray(raw)) {
                    const resolvedArr: any[] = []
                    cache.set(idx, resolvedArr)
                    for (const item of raw) {
                        resolvedArr.push(resolve(item))
                    }
                    return resolvedArr
                }

                const keys = Object.keys(raw)
                const isRefObj = keys.every(k => k.startsWith('_'))

                if (isRefObj) {
                    const resolvedObj: any = {}
                    cache.set(idx, resolvedObj)
                    for (const k of keys) {
                        const keyIdx = parseInt(k.slice(1), 10)
                        const propName = resolve(keyIdx)
                        const valIdx = raw[k]
                        resolvedObj[propName] = resolve(valIdx)
                    }
                    return resolvedObj
                } else {
                    const resolvedObj: any = {}
                    cache.set(idx, resolvedObj)
                    for (const k of keys) {
                        resolvedObj[k] = resolve(raw[k])
                    }
                    return resolvedObj
                }
            }

            for (let i = 0; i < parsed.length; i++) {
                const resObj = resolve(i)
                if (resObj && typeof resObj === 'object' && resObj.slug && resObj.title && resObj.chapters !== undefined) {
                    if (Array.isArray(resObj.genres)) {
                        genresMap.set(resObj.slug, resObj.genres.filter((g: any) => typeof g === 'string'))
                    }
                }
            }
        } catch (e) {
            // Silence parsing errors
        }
        return genresMap
    }
}
