import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execute = promisify(execFile);

const bases = {
    TruyenFull: 'https://truyenfull.live',
    XaLoSach: 'https://xalosach.com',
    TruyenHH: 'https://truyenhh.com',
    TruyenYY: 'https://truyenyy.online',
    WikiTruyenViet: 'https://vi.wikisource.org',
    ProjectGutenberg: 'https://www.gutenberg.org',
};
const samplePaths = {
    TruyenFull: '/dai-duong-song-long-truyen/',
    XaLoSach: '/toan-cau-bang-phong-ta-che-tao-phong-an-toan-tai-tan-the-0.html',
    TruyenHH: '/truyen/sieu-cap-cung-chieu/',
    TruyenYY: '/truyen/linh-vu-thien-ha',
    WikiTruyenViet: 'Tiếng gọi của rừng thẳm',
    ProjectGutenberg: '1342',
};

function checkUrl(value) {
    assert.equal(typeof value, 'string');
    const url = new URL(value);
    assert(['https:', 'http:'].includes(url.protocol), 'Invalid image URL: ' + value);
}

async function test(id, base) {
    let requests = 0;
    let lastUrl = '';
    const responses = new Map();
    const Application = {
        async scheduleRequest(request) {
            lastUrl = request.url;
            if (process.env.NOVEL_TEST_SECTIONS_ONLY === '1' && responses.has(request.url)) return responses.get(request.url);
            if (++requests > 150) throw new Error('Request limit reached at ' + lastUrl);
            if (process.env.NOVEL_HTTP_CLIENT === 'powershell') {
                const { stdout } = await execute('pwsh', ['-NoProfile', '-File', 'scripts/fetch-public-page.ps1', '-Uri', request.url],
                    { maxBuffer: 32 * 1024 * 1024, timeout: 30000, encoding: 'utf8' });
                const result = [{ status: 200 }, stdout];
                responses.set(request.url, result);
                return result;
            }
            const response = await fetch(request.url, {
                headers: request.headers, signal: AbortSignal.timeout(15000),
            });
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return [{ status: response.status }, await response.arrayBuffer()];
        },
        arrayBufferToUTF8String: data => typeof data === 'string' ? data : Buffer.from(data).toString('utf8'),
            sleep: async seconds => new Promise(resolve => setTimeout(resolve, seconds * 1000)),
    };
    const context = vm.createContext({ Application });
    vm.runInContext(fs.readFileSync('bundles/0.9/stable/' + id + '/index.js', 'utf8'), context);
    const source = context.source[id];
    if (id === 'WikiTruyenViet' && process.env.NOVEL_WIKI_ONLY_TITLE) {
        const details = await source.getMangaDetails(process.env.NOVEL_WIKI_ONLY_TITLE);
        const chapters = await source.getChapters(details);
        assert(chapters.length);
        const reader = await source.getChapterDetails(chapters[0]);
        assert(reader.html.includes('<p>'));
        return { title: details.mangaInfo.primaryTitle, chapters: chapters.length, requests };
    }
    const sections = await source.getDiscoverSections();
    let cards = [];
    const sectionCounts = [];
    for (const section of sections) {
        const items = (await source.getDiscoverSectionItems(section)).items;
        assert(items.length, 'Empty section: ' + section.title);
        items.forEach(card => checkUrl(card.imageUrl));
        sectionCounts.push([section.title, items.length]);
        cards.push(...items);
    }
    assert(cards.length, 'No discover cards');
    cards.forEach(card => checkUrl(card.imageUrl));
    if (process.env.NOVEL_TEST_SECTIONS_ONLY === '1') return { sectionCounts, requests };
    if (id === 'WikiTruyenViet' && process.env.NOVEL_TEST_WORLD === '1') {
        const worldSection = sections.find(s => s.id === 'world');
        const world = (await source.getDiscoverSectionItems(worldSection)).items;
        const selectedWorld = process.env.NOVEL_WORLD_TITLE ? world.filter(book => book.title === process.env.NOVEL_WORLD_TITLE) : world;
        assert(selectedWorld.length, 'No matching world title');
        for (const book of selectedWorld) {
            const details = await source.getMangaDetails(book.mangaId);
            const chapters = await source.getChapters(details);
            const reader = await source.getChapterDetails(chapters[0]);
            assert(reader.html.includes('<p>'), 'Empty world book: ' + book.title);
        }
    }
    const query = id === 'WikiTruyenViet' ? 'Tiếng gọi của rừng thẳm' :
        id === 'ProjectGutenberg' ? 'Pride and Prejudice' : cards[0].title.slice(0, 24);
    const search = await source.getSearchResults({ title: query }, undefined);
    assert(search.items.length, 'No search results');
    search.items.forEach(card => checkUrl(card.imageUrl));
    const details = await source.getMangaDetails(samplePaths[id] || cards[0].mangaId);
    assert(details.mangaInfo.primaryTitle);
    assert.equal(details.mangaInfo.contentType, 'novel');
    checkUrl(details.mangaInfo.thumbnailUrl);
    const chapters = await source.getChapters(details);
    assert(chapters.length, 'No chapters');
    const reader = await source.getChapterDetails(chapters[0]);
    assert.equal(reader.type, 'html');
    assert(reader.html.includes('<p>'), 'No reader paragraphs');
    return { sectionCounts, cards: cards.length, search: search.items.length, chapters: chapters.length, requests };
}

const selected = Object.entries(bases).filter(([id]) => !process.argv[2] || id === process.argv[2]);
assert(selected.length, 'Unknown source ID');
const results = await Promise.allSettled(selected.map(([id, base]) => test(id, base)));
for (const [index, result] of results.entries()) {
    const id = selected[index][0];
    console.log(id, result.status === 'fulfilled' ? result.value :
        'FAIL: ' + result.reason.message + (result.reason.cause?.message ? ' / ' + result.reason.cause.message : ''));
}
if (results.some(result => result.status === 'rejected')) process.exitCode = 1;
