import {
    CloudflareError,
    ContentRating,
    ExtensionInfo,
    SearchQuery,
    SourceBadge,
    SourceIntents,
    SourceManga,
} from '@paperback/types';
import {
    BadgeColor,
    CompatWrapper,
    ContentRating as LegacyContentRating,
    convert08RequestTo09Request,
    SourceInfo as LegacySourceInfo,
    SourceIntents as LegacySourceIntents,
} from '@paperback/types/lib/compat/0.8';

function sanitizeUrl(raw: string | undefined): string {
    if (!raw) return '';
    return String(raw).trim().replace(/[^\x21-\x7E]/g, (ch) => encodeURIComponent(ch));
}

function mapContentRating(rating?: LegacyContentRating): ContentRating {
    switch (rating) {
        case LegacyContentRating.ADULT:
            return ContentRating.ADULT;
        case LegacyContentRating.MATURE:
            return ContentRating.MATURE;
        default:
            return ContentRating.EVERYONE;
    }
}

function mapBadges(sourceTags?: LegacySourceInfo['sourceTags']): SourceBadge[] {
    return (sourceTags ?? []).map((tag) => {
        switch (tag.type) {
            case BadgeColor.BLUE:
                return { label: tag.text, backgroundColor: '#1E40AF', textColor: '#ffffff' };
            case BadgeColor.GREEN:
                return { label: tag.text, backgroundColor: '#15803d', textColor: '#ffffff' };
            case BadgeColor.GREY:
                return { label: tag.text, backgroundColor: '#1F2937', textColor: '#ffffff' };
            case BadgeColor.RED:
                return { label: tag.text, backgroundColor: '#991B1B', textColor: '#ffffff' };
            case BadgeColor.YELLOW:
                return { label: tag.text, backgroundColor: '#EAB308', textColor: '#000000' };
            default:
                return { label: tag.text, backgroundColor: '#1E40AF', textColor: '#ffffff' };
        }
    });
}

function mapCapabilities(intents?: number): SourceIntents[] {
    const caps: SourceIntents[] = [];
    const mask = intents ?? 0;
    if (mask & LegacySourceIntents.MANGA_CHAPTERS) caps.push(SourceIntents.CHAPTER_PROVIDING);
    if (mask & LegacySourceIntents.MANGA_TRACKING) caps.push(SourceIntents.PROGRESS_PROVIDING);
    if (mask & LegacySourceIntents.HOMEPAGE_SECTIONS) caps.push(SourceIntents.DISCOVER_SECTION_PROVIDING);
    if (mask & LegacySourceIntents.COLLECTION_MANAGEMENT) caps.push(SourceIntents.MANAGED_COLLECTION_PROVIDING);
    if (mask & LegacySourceIntents.CLOUDFLARE_BYPASS_REQUIRED) caps.push(SourceIntents.CLOUDFLARE_BYPASS_PROVIDING);
    if (mask & LegacySourceIntents.SETTINGS_UI) caps.push(SourceIntents.SETTINGS_FORM_PROVIDING);
    caps.push(SourceIntents.SEARCH_RESULT_PROVIDING);
    return caps;
}

export function to09SourceInfo(legacyInfo: LegacySourceInfo): ExtensionInfo {
    return {
        version: legacyInfo.version,
        name: legacyInfo.name,
        icon: 'icon.png',
        description: legacyInfo.description,
        contentRating: mapContentRating(legacyInfo.contentRating),
        developers: [
            {
                name: legacyInfo.author,
                ...(legacyInfo.authorWebsite ? { website: legacyInfo.authorWebsite } : {}),
            },
        ],
        badges: mapBadges(legacyInfo.sourceTags),
        capabilities: mapCapabilities(legacyInfo.intents),
    };
}

export function wrap08Extension(legacyInfo: LegacySourceInfo, legacySource: any) {
    const defaultContentRating = mapContentRating(legacyInfo.contentRating);

    const wrapped = CompatWrapper(
        { registerHomeSectionsInInitialise: false },
        legacySource,
        {
            async getSearchResults(query: SearchQuery, metadata: any) {
                const legacyQuery: any = {
                    title: query?.title ?? '',
                    includedTags: [],
                    excludedTags: [],
                    parameters: {},
                };

                const filters = Array.isArray(query?.filters) ? query.filters : [];
                for (const filter of filters) {
                    if (!filter || filter.value === undefined || filter.value === null) continue;
                    if (typeof filter.value === 'string') {
                        legacyQuery.parameters[filter.id] = filter.value;
                    } else if (typeof filter.value === 'object') {
                        for (const tag of Object.keys(filter.value)) {
                            const state = (filter.value as Record<string, any>)[tag];
                            if (state === 'included') {
                                legacyQuery.includedTags.push({ id: tag, label: tag });
                            } else if (state === 'excluded') {
                                legacyQuery.excludedTags.push({ id: tag, label: tag });
                            }
                        }
                    }
                }

                const legacyResults = await legacySource.getSearchResults(legacyQuery, metadata);
                return {
                    items: (legacyResults?.results ?? []).map((x: any) => ({
                        imageUrl: sanitizeUrl(x.image),
                        title: x.title,
                        mangaId: x.mangaId,
                        subtitle: x.subtitle,
                        contentRating: defaultContentRating,
                    })),
                    metadata: legacyResults?.metadata,
                };
            },

            async getMangaDetails(mangaId: string): Promise<SourceManga> {
                const legacyManga = await legacySource.getMangaDetails(mangaId);
                const info = legacyManga.mangaInfo;
                const titles = [...(info.titles ?? [])];
                const primaryTitle = titles.shift() ?? mangaId;

                return {
                    mangaId: legacyManga.id ?? mangaId,
                    mangaInfo: {
                        contentRating: defaultContentRating,
                        primaryTitle,
                        secondaryTitles: titles,
                        synopsis: info.desc ?? '',
                        thumbnailUrl: sanitizeUrl(info.image),
                        status: info.status,
                        author: info.author,
                        artist: info.artist,
                        rating: info.rating,
                        tagGroups: (info.tags ?? []).map((sec: any) => ({
                            id: sec.id,
                            title: sec.label,
                            tags: (sec.tags ?? []).map((t: any) => ({
                                id: t.id,
                                title: t.label,
                            })),
                        })),
                    },
                };
            },
        } as any
    );

    return new Proxy(wrapped, {
        has(target, prop) {
            return prop in target;
        },
        get(target, prop, receiver) {
            const value = Reflect.get(target, prop, receiver);
            if (typeof value !== 'function') {
                return value;
            }
            return async (...args: any[]) => {
                try {
                    const res = await value.apply(target, args);
                    if (prop === 'getDiscoverSections' && Array.isArray(res)) {
                        const byId = new Map<string, any>();
                        for (const sec of res) {
                            if (sec?.id) byId.set(sec.id, sec);
                        }
                        return Array.from(byId.values());
                    }
                    if (prop === 'getDiscoverSectionItems' && res && Array.isArray(res.items)) {
                        return {
                            ...res,
                            items: res.items.map((item: any) => ({
                                ...item,
                                imageUrl: sanitizeUrl(item.imageUrl),
                            })),
                        };
                    }
                    if (prop === 'getChapterDetails' && res && Array.isArray(res.pages)) {
                        return {
                            ...res,
                            pages: res.pages.map((p: string) => sanitizeUrl(p)),
                        };
                    }
                    return res;
                } catch (err: any) {
                    const msg = String(err?.message ?? err ?? '');
                    if (
                        msg.includes('CLOUDFLARE BYPASS ERROR') &&
                        typeof legacySource.getCloudflareBypassRequestAsync === 'function'
                    ) {
                        const cfReq = await legacySource.getCloudflareBypassRequestAsync();
                        throw new CloudflareError(convert08RequestTo09Request(cfReq));
                    }
                    throw err;
                }
            };
        },
    });
}
