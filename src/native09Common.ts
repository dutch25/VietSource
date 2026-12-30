import {
    ButtonRow,
    ContentRating,
    Form,
    InputRow,
    Section,
    SelectRow,
    type Chapter,
    type DiscoverSectionItem,
    type FormSectionElement,
    type Metadata,
    type PagedResults,
    type SearchFilter,
    type SearchResultItem,
    type SourceManga,
    type TagSection,
} from '@paperback/types';

export function getStoredBaseUrl(defaultUrl: string): string {
    const saved = Application.getState('baseUrl');
    if (typeof saved === 'string' && saved.trim()) {
        return saved.trim().replace(/\/+$/, '');
    }
    return defaultUrl.replace(/\/+$/, '');
}

function domainStem(urlStr: string): string {
    try {
        const host = new URL(urlStr).hostname.replace(/^www\./i, '').toLowerCase();
        const label = host.split('.')[0] ?? '';
        return label.replace(/\d+$/, '');
    } catch {
        return '';
    }
}

export function detectRedirectOrigin(
    info: { responseUrl?: string; html?: string },
    currentBaseUrl: string,
): string | undefined {
    const currentOrigin = currentBaseUrl.replace(/\/+$/, '');
    const stem = domainStem(currentOrigin);
    if (!stem || stem.length < 4) return undefined;

    const candidates: string[] = [];
    if (info.responseUrl) candidates.push(info.responseUrl);
    if (info.html) {
        const canon = info.html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["'](https?:\/\/[^"']+)["']/i)?.[1];
        const ogUrl = info.html.match(/<meta[^>]+property=["']og:url["'][^>]+content=["'](https?:\/\/[^"']+)["']/i)?.[1];
        if (canon) candidates.push(canon);
        if (ogUrl) candidates.push(ogUrl);
    }

    for (const raw of candidates) {
        try {
            const u = new URL(raw);
            if (!/^https?:$/i.test(u.protocol)) continue;
            const origin = `${u.protocol}//${u.host}`;
            if (origin.toLowerCase() === currentOrigin.toLowerCase()) continue;
            if (domainStem(origin).includes(stem.slice(0, 6))) {
                Application.setState(origin, 'baseUrl');
                return origin;
            }
        } catch {
            // ignore invalid URLs
        }
    }
    return undefined;
}

export async function probeNextNumberedDomain(
    currentBaseUrl: string,
    probeFn: (candidateOrigin: string) => Promise<boolean>,
): Promise<string | undefined> {
    const match = currentBaseUrl.replace(/\/+$/, '').match(/^(https?:\/\/(?:www\.)?[a-z-]+?)(\d+)(\.[a-z.]+)$/i);
    if (!match) return undefined;
    const [, prefix, numStr, tld] = match;
    const start = Number(numStr);
    if (isNaN(start)) return undefined;
    for (let nextNum = start + 1; nextNum <= start + 5; nextNum++) {
        const candidate = `${prefix}${nextNum}${tld}`;
        try {
            if (await probeFn(candidate)) {
                Application.setState(candidate, 'baseUrl');
                return candidate;
            }
        } catch {
            // try next candidate
        }
    }
    return undefined;
}

export class DomainSettingsForm extends Form {
    private currentUrl: string;

    constructor(private readonly defaultUrl: string) {
        super();
        this.currentUrl = getStoredBaseUrl(defaultUrl);
    }

    override getSections(): FormSectionElement<unknown>[] {
        return [
            Section(
                {
                    id: 'domain_settings',
                    header: 'Cài đặt nguồn',
                    footer: `Mặc định: ${this.defaultUrl}`,
                },
                [
                    InputRow('baseUrl', {
                        title: 'URL cơ sở',
                        value: this.currentUrl,
                        onValueChange: Application.Selector(this as DomainSettingsForm, 'onUrlChange'),
                    }),
                    ButtonRow('resetUrl', {
                        title: 'Khôi phục URL mặc định',
                        onSelect: Application.Selector(this as DomainSettingsForm, 'onReset'),
                    }),
                ],
            ),
        ];
    }

    async onUrlChange(value: string): Promise<void> {
        const trimmed = value.trim().replace(/\/+$/, '');
        this.currentUrl = trimmed || this.defaultUrl;
        Application.setState(this.currentUrl, 'baseUrl');
    }

    async onReset(): Promise<void> {
        this.currentUrl = this.defaultUrl;
        Application.setState(this.defaultUrl, 'baseUrl');
        this.reloadForm();
    }
}

export interface FilterGroupConfig {
    id: string;
    title: string;
    items: { id: string; title: string }[];
    maxItemCount?: number;
}

export class AdvancedFilterForm extends Form {
    override get requiresExplicitSubmission(): boolean {
        return true;
    }

    private readonly selected: Record<string, string[]> = {};

    constructor(
        groups: FilterGroupConfig[],
        initial?: Record<string, unknown>,
    ) {
        super();
        this.groups = groups.map(group => ({
            ...group,
            items: group.id === 'status'
                ? group.items
                : [...group.items].sort((a, b) => a.title.localeCompare(b.title, 'vi', { sensitivity: 'base' })),
        }));
        for (const group of this.groups) {
            const initVal = initial?.[group.id];
            if (Array.isArray(initVal)) {
                this.selected[group.id] = initVal.filter((v): v is string => typeof v === 'string');
            } else if (typeof initVal === 'string' && initVal) {
                this.selected[group.id] = [initVal];
            } else if (group.id === 'genres' && typeof initial?.genre === 'string' && initial.genre) {
                this.selected[group.id] = [initial.genre];
            } else {
                this.selected[group.id] = [];
            }
        }
    }

    private readonly groups: FilterGroupConfig[];

    override getSections(): FormSectionElement<unknown>[] {
        return this.groups.map(group =>
            Section(group.id, [
                SelectRow(group.id, {
                    title: group.title,
                    value: this.selected[group.id] ?? [],
                    minItemCount: 0,
                    maxItemCount: group.maxItemCount ?? 1,
                    layout: 'list',
                    items: group.items,
                    options: group.items,
                    onValueChange: Application.Selector(this as AdvancedFilterForm, 'onGroupChange_' + group.id),
                } as any),
            ]),
        );
    }

    async onGroupChange_genres(value: string[]): Promise<void> {
        this.selected['genres'] = value;
    }

    async onGroupChange_status(value: string[]): Promise<void> {
        this.selected['status'] = value;
    }

    async onGroupChange_exclude(value: string[]): Promise<void> {
        this.selected['exclude'] = value;
    }

    override async formDidSubmit(): Promise<void> {}
    override formDidCancel(): void {}

    getSearchQueryMetadata(): Metadata {
        const meta: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(this.selected)) {
            if (v.length > 0) meta[k] = v;
        }
        return meta;
    }

    to09SearchFilters(): SearchFilter[] {
        const hasExclude = this.groups.some(g => g.id === 'exclude');
        const filters: SearchFilter[] = [];
        for (const group of this.groups) {
            if (group.id === 'exclude') continue;
            const options = group.items.map(i => ({ id: i.id, value: i.title }));
            if (group.id === 'status' || (group.maxItemCount ?? 1) <= 1 && group.id !== 'genres') {
                filters.push({
                    type: 'dropdown',
                    id: group.id,
                    title: group.title,
                    options: [{ id: '', value: 'Tất cả' }, ...options],
                    value: this.selected[group.id]?.[0] ?? '',
                });
            } else {
                const initValue: Record<string, 'included' | 'excluded'> = {};
                for (const id of this.selected[group.id] ?? []) initValue[id] = 'included';
                if (group.id === 'genres' && hasExclude) {
                    for (const id of this.selected['exclude'] ?? []) initValue[id] = 'excluded';
                }
                filters.push({
                    type: 'multiselect',
                    id: group.id,
                    title: group.title,
                    options,
                    value: initValue,
                    allowExclusion: group.id === 'genres' && hasExclude,
                    allowEmptySelection: true,
                    maximum: group.maxItemCount,
                });
            }
        }
        return filters;
    }
}

export function installLegacyAppShim(): void {
    const g = globalThis as Record<string, unknown>;
    if (g.App) return;
    g.App = {
        createSourceStateManager: () => ({
            retrieve: async (k: string) => Application.getState(k),
            store: async (k: string, v: unknown) => Application.setState(v as string, k),
        }),
        createRequestManager: () => ({}),
        createRequest: (obj: unknown) => obj,
        createDUISection: (obj: unknown) => obj,
        createDUIInputField: (obj: unknown) => obj,
        createDUIButton: (obj: unknown) => obj,
        createHomeSection: (obj: unknown) => obj,
        createPartialSourceManga: (obj: unknown) => obj,
        createSourceManga: (obj: unknown) => obj,
        createMangaInfo: (obj: unknown) => obj,
        createChapter: (obj: unknown) => obj,
        createChapterDetails: (obj: unknown) => obj,
        createPagedResults: (obj: unknown) => obj,
        createTagSection: (obj: unknown) => obj,
        createTag: (obj: unknown) => obj,
    };
}

export interface LegacyMangaTile {
    mangaId: string;
    title: string;
    image: string;
    subtitle?: string;
    subtitleText?: string;
}

export function sortGenresAlpha<T extends { title: string }>(items: T[]): T[] {
    return [...items].sort((a, b) => a.title.localeCompare(b.title, 'vi', { sensitivity: 'base' }));
}

export function to09SearchItems(tiles: LegacyMangaTile[]): SearchResultItem[] {
    return tiles.map(t => {
        const sub = t.subtitle || t.subtitleText;
        return {
            mangaId: t.mangaId,
            title: t.title || t.mangaId,
            imageUrl: t.image,
            ...(sub ? { subtitle: sub } : {}),
        };
    });
}

export function to09CarouselItems(tiles: LegacyMangaTile[], featured = false): DiscoverSectionItem[] {
    return tiles.map(t => {
        const sub = t.subtitle || t.subtitleText;
        return featured
            ? {
                type: 'featuredCarouselItem' as const,
                mangaId: t.mangaId,
                title: t.title || t.mangaId,
                imageUrl: t.image,
                ...(sub ? { supertitle: sub } : {}),
            }
            : {
                type: 'simpleCarouselItem' as const,
                mangaId: t.mangaId,
                title: t.title || t.mangaId,
                imageUrl: t.image,
                ...(sub ? { subtitle: sub } : {}),
            };
    });
}

export function to09SourceManga(legacy: any, fallbackRating: ContentRating, shareUrl: string): SourceManga {
    const info = legacy?.mangaInfo ?? {};
    const titles: string[] = Array.isArray(info.titles) ? info.titles.filter(Boolean) : [];
    const primaryTitle = titles[0] || legacy?.id || 'Unknown';
    const rawTags = Array.isArray(info.tags) ? info.tags : [];
    const tagGroups: TagSection[] = rawTags.map((tg: any) => ({
        id: String(tg.id ?? 'tags'),
        title: String(tg.label ?? 'Thể Loại'),
        tags: (Array.isArray(tg.tags) ? tg.tags : []).map((t: any) => ({
            id: String(t.id ?? ''),
            title: String(t.label ?? t.title ?? ''),
        })),
    }));
    const rawRating = String(info.rating ?? '').toUpperCase();
    const contentRating = rawRating === 'ADULT'
        ? ContentRating.ADULT
        : rawRating === 'MATURE'
            ? ContentRating.MATURE
            : rawRating === 'EVERYONE' || rawRating === 'SAFE'
                ? ContentRating.EVERYONE
                : fallbackRating;

    return {
        mangaId: String(legacy?.id ?? ''),
        mangaInfo: {
            primaryTitle,
            secondaryTitles: titles.slice(1),
            thumbnailUrl: String(info.image ?? ''),
            synopsis: String(info.desc ?? ''),
            author: info.author ? String(info.author) : undefined,
            artist: info.artist ? String(info.artist) : undefined,
            status: info.status ? String(info.status) : undefined,
            tagGroups,
            contentRating,
            shareUrl,
        },
    };
}

export function to09Chapters(legacyChapters: any[], sourceManga: SourceManga): Chapter[] {
    const list = legacyChapters ?? [];
    const total = list.length;
    const firstNum = total >= 2 && typeof list[0]?.chapNum === 'number' ? list[0].chapNum : NaN;
    const lastNum = total >= 2 && typeof list[total - 1]?.chapNum === 'number' ? list[total - 1].chapNum : NaN;
    const isDescending = !isNaN(firstNum) && !isNaN(lastNum) && firstNum > lastNum;

    return list.map((ch: any, idx: number) => ({
        chapterId: String(ch.id ?? ''),
        sourceManga,
        title: String(ch.name ?? ch.title ?? '').trim() || `Chapter ${ch.chapNum ?? idx + 1}`,
        chapNum: typeof ch.chapNum === 'number' && !isNaN(ch.chapNum) ? ch.chapNum : idx + 1,
        langCode: String(ch.langCode ?? 'vi'),
        ...(ch.time instanceof Date && !isNaN(ch.time.getTime()) ? { publishDate: ch.time } : {}),
        ...(typeof ch.volume === 'number' ? { volume: ch.volume } : {}),
        sortingIndex: typeof ch.sortingIndex === 'number' ? ch.sortingIndex : (isDescending ? total - 1 - idx : idx),
    }));
}

export function normalize09SearchQuery(query: any): any {
    const meta: Record<string, unknown> = {
        ...(query?.metadata && typeof query.metadata === 'object' ? query.metadata : {}),
    };
    const filters = Array.isArray(query?.filters) ? query.filters : [];
    for (const f of filters) {
        if (!f || !f.id) continue;
        if (typeof f.value === 'string') {
            if (f.value) {
                meta[f.id] = f.id === 'status' ? [f.value] : [f.value];
                if (f.id === 'genre' || f.id === 'genres') meta.genre = f.value;
            }
        } else if (f.value && typeof f.value === 'object' && !Array.isArray(f.value)) {
            const inc: string[] = [];
            const exc: string[] = [];
            for (const [k, state] of Object.entries(f.value)) {
                if (state === 'included') inc.push(k);
                else if (state === 'excluded') exc.push(k);
            }
            if (inc.length > 0) {
                meta[f.id] = inc;
                if (f.id === 'genres' && inc.length === 1) meta.genre = inc[0];
            }
            if (exc.length > 0) meta.exclude = exc;
        }
    }
    return {
        ...(query ?? {}),
        filters,
        metadata: meta,
    };
}

export function expose09Extension<T extends {
    initialise(): Promise<void>;
    getDiscoverSections(): Promise<any[]>;
    getDiscoverSectionItems(section: any, metadata?: unknown): Promise<PagedResults<DiscoverSectionItem>>;
    getSearchResults(query: any, metadata?: unknown, sortingOption?: any): Promise<PagedResults<SearchResultItem>>;
    getMangaDetails(mangaId: string): Promise<SourceManga>;
    getChapters(sourceManga: SourceManga): Promise<Chapter[]>;
    getChapterDetails(chapter: Chapter): Promise<any>;
    getSortingOptions?(query: any): Promise<any[]>;
    getSearchFilters?(): Promise<SearchFilter[]>;
    getAdvancedSearchForm?(query: any): Promise<Form>;
    getSettingsForm?(): Promise<Form>;
    cloudflareBypassCompleted?(request: any, cookies: any[], localStorage: Record<string, string>): Promise<void>;
    saveCloudflareBypassCookies?(cookies: any[]): Promise<void>;
}>(ext: T) {
    const hasFilters = typeof ext.getSearchFilters === 'function' || typeof ext.getAdvancedSearchForm === 'function';
    return {
        initialise: ext.initialise.bind(ext),
        getDiscoverSections: ext.getDiscoverSections.bind(ext),
        getDiscoverSectionItems: ext.getDiscoverSectionItems.bind(ext),
        async getSearchResults(query: any, metadata?: unknown, sortingOption?: any): Promise<PagedResults<SearchResultItem>> {
            return ext.getSearchResults(normalize09SearchQuery(query), metadata, sortingOption);
        },
        getMangaDetails: ext.getMangaDetails.bind(ext),
        getChapters: ext.getChapters.bind(ext),
        getChapterDetails: ext.getChapterDetails.bind(ext),
        async getViewMoreItems(id: string, metadata?: unknown): Promise<PagedResults<DiscoverSectionItem>> {
            const section = (await ext.getDiscoverSections()).find(s => s.id === id);
            return section ? ext.getDiscoverSectionItems(section, metadata) : { items: [] };
        },
        ...(hasFilters
            ? {
                async getSearchFilters(): Promise<SearchFilter[]> {
                    if (typeof ext.getSearchFilters === 'function') {
                        return ext.getSearchFilters();
                    }
                    const form = await ext.getAdvancedSearchForm!({ title: '', filters: [] });
                    if (form && typeof (form as AdvancedFilterForm).to09SearchFilters === 'function') {
                        return (form as AdvancedFilterForm).to09SearchFilters();
                    }
                    return [];
                },
            }
            : {}),
        ...(typeof ext.getSortingOptions === 'function' ? { getSortingOptions: ext.getSortingOptions.bind(ext) } : {}),
        ...(typeof ext.getAdvancedSearchForm === 'function' ? { getAdvancedSearchForm: ext.getAdvancedSearchForm.bind(ext) } : {}),
        ...(typeof ext.getSettingsForm === 'function' ? { getSettingsForm: ext.getSettingsForm.bind(ext) } : {}),
        ...(typeof ext.cloudflareBypassCompleted === 'function' ? { cloudflareBypassCompleted: ext.cloudflareBypassCompleted.bind(ext) } : {}),
        ...(typeof ext.saveCloudflareBypassCookies === 'function' ? { saveCloudflareBypassCookies: ext.saveCloudflareBypassCookies.bind(ext) } : {}),
    };
}
