// Replay locally saved public HTML from .bundle/novel-fixtures and .bundle/novel-audit.
// These snapshots are optional and are never published with the extension.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const audit = '.bundle/novel-audit/';
const full = '.bundle/novel-fixtures/';
const cases = [
    ['TruyenFull', 'https://truyenfull.live', '.bundle/truyenfull-live/home.html', '.bundle/truyenfull-live/story.html',
        '.bundle/truyenfull-live/chapter.html', '.bundle/truyenfull-live/search.html', '/dai-duong-song-long-truyen/'],
    ['XaLoSach', 'https://xalosach.com', audit + 'xalosach.com.html', audit + 'xalo-story.html', audit + 'xalo-chapter.html', audit + 'xalo-search.html', '/toan-cau-bang-phong-ta-che-tao-phong-an-toan-tai-tan-the-0.html'],
    ['TruyenHH', 'https://truyenhh.com', audit + 'truyenhh.com.html', audit + 'hh-story.html', audit + 'hh-chapter.html', audit + 'hh-search.html', '/truyen/sieu-cap-cung-chieu/'],
    ['TruyenYY', 'https://truyenyy.online', audit + 'truyenyy.online.html', audit + 'yy-story.html', audit + 'yy-chapter.html', audit + 'yy-search.html', '/truyen/linh-vu-thien-ha'],
];
for (const [id, base, home, story, chapter, search, path] of cases) {
    for (const file of [home, story, chapter, search].filter(Boolean)) {
        assert(fs.existsSync(file), 'Missing fixture ' + file);
    }
    const Application = {
        async scheduleRequest({ url }) {
            const parsed = new URL(url);
            const route = parsed.pathname;
            let file;
            if (['XaLoSach', 'TruyenHH'].includes(id) && route.startsWith('/the-loai/')) file = home;
            else if (id === 'TruyenYY' && (route.startsWith('/danh-sach/') || route.startsWith('/bang-xep-hang'))) file = home;
            else if (route === path) file = story;
            else if (id === 'TruyenFull' && route.startsWith('/danh-sach/')) {
                file = '.bundle/truyenfull-live/' + route.split('/')[2] + '.html';
            }
            else if (route === '/') file = parsed.search && search ? search : home;
            else if (route.includes('tim-kiem')) file = search || home;
            else if (route.includes('/chuong/') || route.includes('/chuong-') || route.includes('/doc-truyen/')) file = chapter;
            else throw new Error('Unexpected fixture URL: ' + url);
            let html = fs.readFileSync(file, 'utf8');
            // This snapshot contains only the first chapter-list page.
            if (id === 'TruyenFull' && route === path) {
                html = html.replace(/href="[^"]*\/trang-\d+\/\#list-chapter"/g, 'href="#list-chapter"');
            }
            return [{ status: 200 }, html];
        },
        arrayBufferToUTF8String: x => x,
        sleep: async () => {},
    };
    const context = vm.createContext({ Application });
    vm.runInContext(fs.readFileSync('bundles/0.9/stable/' + id + '/index.js', 'utf8'), context);
    const source = context.source[id];
    const cards = [];
    for (const section of await source.getDiscoverSections()) {
        cards.push(...(await source.getDiscoverSectionItems(section)).items);
    }
    assert(cards.length, id + ' no cards');
    for (const card of cards) {
        if (card.type === 'genresCarouselItem') {
            assert(card.name && card.searchQuery, id + ' invalid genre item');
        } else {
            assert(['http:', 'https:'].includes(new URL(card.imageUrl).protocol));
        }
    }
    if (search) {
        const results = await source.getSearchResults({ title: 'test' }, undefined);
        assert(results.items.length, id + ' no search results');
        for (const card of results.items) assert(['http:', 'https:'].includes(new URL(card.imageUrl).protocol));
    }
    const details = await source.getMangaDetails(path);
    assert(details.mangaInfo.primaryTitle);
    assert.equal(details.mangaInfo.contentType, 'novel');
    assert(['http:', 'https:'].includes(new URL(details.mangaInfo.thumbnailUrl).protocol));
    const chapters = await source.getChapters(details);
    assert(chapters.length, id + ' no chapters');
    const reader = await source.getChapterDetails(chapters[0]);
    assert.equal(reader.type, 'html');
    assert(reader.html.includes('<p>'), id + ' no paragraphs');
    console.log(id, 'snapshot replay passed', { cards: cards.length, chapters: chapters.length });
}
