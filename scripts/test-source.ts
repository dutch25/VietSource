/* eslint-disable no-console */
import * as path from 'path';
import * as cheerio from 'cheerio';

type Dict = Record<string, any>;

function setupPaperbackGlobalApp(): void {
    const storeMap = new Map<string, any>();
    const cookieJar = new Map<string, Map<string, string>>();

    (global as any).Application = {
        registerInterceptor: () => {},
        unregisterInterceptor: () => {},
        getDefaultUserAgent: async () =>
            'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
        setState: (value: any, key: string) => storeMap.set(key, value),
        getState: (key: string) => storeMap.get(key),
        setSecureState: (value: any, key: string) => storeMap.set(`keychain:${key}`, value),
        getSecureState: (key: string) => storeMap.get(`keychain:${key}`),
    };

    (global as any).App = {
        createSourceStateManager: () => ({
            store: async (key: string, value: any) => {
                storeMap.set(key, value);
            },
            retrieve: async (key: string) => storeMap.get(key),
            keychain: {
                store: async (key: string, value: any) => {
                    storeMap.set(`keychain:${key}`, value);
                },
                retrieve: async (key: string) => storeMap.get(`keychain:${key}`),
            },
        }),
        createRequest: (obj: Dict) => ({ ...obj }),
        createRequestManager: (options: Dict) => {
            const interceptor = options?.interceptor;
            const defaultUA =
                'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

            const manager: Dict = {
                requestsPerSecond: options?.requestsPerSecond ?? 3,
                requestTimeout: options?.requestTimeout ?? 20000,
                interceptor,
                getDefaultUserAgent: async () => defaultUA,
                schedule: async (request: Dict, _retryCount = 1) => {
                    let req = { ...request, headers: { ...(request.headers ?? {}) } };
                    if (interceptor?.interceptRequest) {
                        req = await interceptor.interceptRequest(req);
                    }

                    const controller = new AbortController();
                    const timeoutMs = manager.requestTimeout || 20000;
                    const timer = setTimeout(() => controller.abort(), timeoutMs);

                    try {
                        const headers: Record<string, string> = {};
                        for (const [k, v] of Object.entries(req.headers ?? {})) {
                            if (v !== undefined && v !== null) {
                                headers[k] = String(v);
                            }
                        }
                        if (!headers['user-agent'] && !headers['User-Agent']) {
                            headers['user-agent'] = defaultUA;
                        }

                        const host = new URL(req.url).hostname;
                        const jar = cookieJar.get(host);
                        if (jar && jar.size > 0 && !headers['cookie'] && !headers['Cookie']) {
                            headers['cookie'] = Array.from(jar.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
                        }

                        const fetchOpts: RequestInit = {
                            method: req.method || 'GET',
                            headers,
                            signal: controller.signal,
                            redirect: 'follow',
                        };
                        if (req.data !== undefined && req.method && req.method.toUpperCase() !== 'GET') {
                            fetchOpts.body = typeof req.data === 'string' ? req.data : JSON.stringify(req.data);
                        }

                        const res = await fetch(req.url, fetchOpts);
                        const buf = Buffer.from(await res.arrayBuffer());
                        const rawHeaders: Record<string, string> = {};
                        res.headers.forEach((value, key) => {
                            rawHeaders[key] = value;
                        });
                        const setCookies = typeof (res.headers as any).getSetCookie === 'function'
                            ? (res.headers as any).getSetCookie() as string[]
                            : (rawHeaders['set-cookie'] ? [rawHeaders['set-cookie']] : []);
                        if (setCookies.length > 0) {
                            const hostJar = cookieJar.get(host) ?? new Map<string, string>();
                            for (const c of setCookies) {
                                const kv = c.split(';')[0];
                                const eqIdx = kv.indexOf('=');
                                if (eqIdx > 0) {
                                    hostJar.set(kv.slice(0, eqIdx).trim(), kv.slice(eqIdx + 1).trim());
                                }
                            }
                            cookieJar.set(host, hostJar);
                        }

                        let pbResponse: Dict = {
                            data: buf.toString('utf8'),
                            rawData: buf,
                            status: res.status,
                            headers: rawHeaders,
                            request: req,
                        };

                        if (interceptor?.interceptResponse) {
                            pbResponse = await interceptor.interceptResponse(pbResponse);
                        }
                        return pbResponse;
                    } finally {
                        clearTimeout(timer);
                    }
                },
            };

            return manager;
        },
        createSourceManga: (obj: Dict) => obj,
        createMangaInfo: (obj: Dict) => obj,
        createPartialSourceManga: (obj: Dict) => obj,
        createChapter: (obj: Dict) => obj,
        createChapterDetails: (obj: Dict) => obj,
        createHomeSection: (obj: Dict) => ({ items: [], ...obj }),
        createTag: (obj: Dict) => obj,
        createTagSection: (obj: Dict) => obj,
        createPagedResults: (obj: Dict) => obj,
        createDUISection: (obj: Dict) => obj,
        createDUINavigationButton: (obj: Dict) => obj,
        createDUIForm: (obj: Dict) => obj,
        createDUIInputField: (obj: Dict) => obj,
        createDUIBinding: (obj: Dict) => obj,
        createDUIButton: (obj: Dict) => obj,
    };
}

async function checkImageReachable(source: any, url: string): Promise<{ ok: boolean; status: number; error?: string }> {
    if (!url) return { ok: false, status: 0, error: 'Empty image URL' };
    try {
        const req = (global as any).App.createRequest({ url, method: 'GET' });
        const res = await source.requestManager.schedule(req, 1);
        return { ok: res.status >= 200 && res.status < 300, status: res.status };
    } catch (err: any) {
        return { ok: false, status: 0, error: err?.message ?? String(err) };
    }
}

async function run(): Promise<void> {
    const args = process.argv.slice(2);
    const sourceName = args.find(a => !a.startsWith('--'));
    if (!sourceName) {
        console.error('Usage: npm run test:source -- <SourceName> [--manga <mangaId>] [--search <keyword>]');
        process.exit(1);
    }

    const mangaIdx = args.indexOf('--manga');
    const customMangaId = mangaIdx !== -1 ? args[mangaIdx + 1] : undefined;
    const searchIdx = args.indexOf('--search');
    const searchKeyword = searchIdx !== -1 ? args[searchIdx + 1] : 'a';

    setupPaperbackGlobalApp();

    const sourcePath = path.resolve(process.cwd(), 'src', sourceName, `${sourceName}.ts`);
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require(sourcePath);
    setupPaperbackGlobalApp();
    const SourceClass = mod[sourceName];
    const SourceInfo = mod[`${sourceName}Info`];

    if (!SourceClass) {
        console.error(`Could not find exported class "${sourceName}" in ${sourcePath}`);
        process.exit(1);
    }

    console.log(`\n=== Testing Source: ${SourceInfo?.name ?? sourceName} (v${SourceInfo?.version ?? '?'}) ===`);
    console.log(`Base URL: ${SourceInfo?.websiteBaseURL ?? 'N/A'}\n`);

    const source = new SourceClass(cheerio);
    let failures = 0;
    let firstMangaId: string | undefined = customMangaId;

    // 1. Homepage Sections
    if (typeof source.getHomePageSections === 'function') {
        try {
            const sections = new Map<string, any>();
            await source.getHomePageSections((section: any) => {
                sections.set(section.id, { ...section, items: [...(section.items ?? [])] });
            });
            console.log(`[PASS] getHomePageSections: ${sections.size} sections`);
            for (const s of sections.values()) {
                const count = s.items?.length ?? 0;
                const badge = count > 0 ? 'OK' : 'EMPTY';
                console.log(`   - [${badge}] ${s.title} (${s.id}): ${count} items`);
                if (count > 0 && !firstMangaId) {
                    firstMangaId = s.items[0].mangaId;
                }
            }
        } catch (err: any) {
            failures++;
            const causeMsg = err?.cause?.message ? ` (${err.cause.message})` : '';
            console.error(`[FAIL] getHomePageSections: ${err?.message ?? err}${causeMsg}`);
        }
    }

    // 2. Search
    if (typeof source.getSearchResults === 'function') {
        try {
            const res = await source.getSearchResults({ title: searchKeyword, includedTags: [], excludedTags: [] }, undefined);
            const count = res?.results?.length ?? 0;
            console.log(`[PASS] getSearchResults("${searchKeyword}"): ${count} results`);
            if (count > 0 && !firstMangaId) {
                firstMangaId = res.results[0].mangaId;
            }
        } catch (err: any) {
            failures++;
            console.error(`[FAIL] getSearchResults: ${err?.message ?? err}`);
        }
    }

    // 3. Tags
    if (typeof source.getSearchTags === 'function') {
        try {
            const tagSections = await source.getSearchTags();
            const totalTags = (tagSections ?? []).reduce((sum: number, sec: any) => sum + (sec.tags?.length ?? 0), 0);
            console.log(`[PASS] getSearchTags: ${tagSections.length} section(s), ${totalTags} tags`);
        } catch (err: any) {
            failures++;
            console.error(`[FAIL] getSearchTags: ${err?.message ?? err}`);
        }
    }

    if (!firstMangaId) {
        console.error('\n[FAIL] No mangaId found to test details/chapters/pages. Pass --manga <id> manually.');
        process.exit(1);
    }

    // 4. Manga Details
    console.log(`\nTesting Manga ID: ${firstMangaId}`);
    try {
        const details = await source.getMangaDetails(firstMangaId);
        const title = details?.mangaInfo?.titles?.[0] ?? '';
        const cover = details?.mangaInfo?.image ?? '';
        const coverCheck = await checkImageReachable(source, cover);
        if (!title) {
            failures++;
            console.error('[FAIL] getMangaDetails: empty title');
        } else {
            console.log(`[PASS] getMangaDetails: "${title}" | cover HTTP ${coverCheck.status} (${coverCheck.ok ? 'OK' : coverCheck.error || 'FAIL'})`);
        }
    } catch (err: any) {
        failures++;
        console.error(`[FAIL] getMangaDetails: ${err?.message ?? err}`);
    }

    // 5. Chapters & History Title Check
    let firstChapterId: string | undefined;
    try {
        const chapters = await source.getChapters(firstMangaId);
        const emptyNameCount = (chapters ?? []).filter((c: any) => !c.name || !String(c.name).trim()).length;
        if (!chapters || chapters.length === 0) {
            failures++;
            console.error('[FAIL] getChapters: 0 chapters returned');
        } else {
            firstChapterId = chapters[0].id;
            if (emptyNameCount > 0) {
                failures++;
                console.error(`[FAIL] getChapters: ${chapters.length} chapters, but ${emptyNameCount} have empty name (causes "No Title" in History!)`);
            } else {
                console.log(`[PASS] getChapters: ${chapters.length} chapters (sample: id="${chapters[0].id}", name="${chapters[0].name}", chapNum=${chapters[0].chapNum})`);
            }
        }
    } catch (err: any) {
        failures++;
        console.error(`[FAIL] getChapters: ${err?.message ?? err}`);
    }

    // 6. Chapter Details & Image Reachability Check
    if (firstChapterId) {
        try {
            const chapDetails = await source.getChapterDetails(firstMangaId, firstChapterId);
            const pages = chapDetails?.pages ?? [];
            if (pages.length === 0) {
                failures++;
                console.error(`[FAIL] getChapterDetails("${firstChapterId}"): 0 pages returned`);
            } else {
                const pageCheck = await checkImageReachable(source, pages[0]);
                if (!pageCheck.ok) {
                    failures++;
                    const errDetail = pageCheck.error ? ` - ${pageCheck.error}` : '';
                    console.error(`[FAIL] getChapterDetails("${firstChapterId}"): ${pages.length} pages, but page[0] returned HTTP ${pageCheck.status}${errDetail} (${pages[0]})`);
                } else {
                    console.log(`[PASS] getChapterDetails("${firstChapterId}"): ${pages.length} pages | page[0] HTTP ${pageCheck.status} OK`);
                }
            }
        } catch (err: any) {
            failures++;
            console.error(`[FAIL] getChapterDetails: ${err?.message ?? err}`);
        }
    }

    console.log(`\n=== Summary: ${failures === 0 ? 'ALL CHECKS PASSED' : `${failures} CHECK(S) FAILED`} ===\n`);
    process.exit(failures === 0 ? 0 : 1);
}

run().catch((err) => {
    console.error('Fatal error:', err);
    process.exit(1);
});
