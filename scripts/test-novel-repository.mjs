import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const manifest = JSON.parse(fs.readFileSync('bundles/0.9/stable/versioning.json', 'utf8'));
assert.equal(manifest.builtWith.types, '1.0.0-alpha.92');
const info = manifest.sources.find(source => source.id === 'TruyenFull');
assert(info?.badges.some(badge => badge.label === 'Novel'));
for (const id of ['XaLoSach', 'TruyenHH', 'TruyenYY', 'TruyenGG']) {
    assert(manifest.sources.some(source => source.id === id), 'Missing source: ' + id);
}

const story = '/truyen-thu/';
const home = '<a href="' + story + '"><img src="/cover.jpg"><h3>Truyện thử</h3></a>';
const details = '<h1>Truyện thử</h1><ul class="list-chapter">' +
    '<li><a href="' + story + 'chuong-1/">Chương 1</a></li>' +
    '<li><a href="' + story + 'chuong-2/">Chương 2</a></li></ul>';
const chapter = '<div id="chapter-c"><p>Đoạn một.</p><p>Đoạn hai.</p></div>';
const Application = {
    async scheduleRequest({ url }) {
        const body = url.includes('/chuong-') ? chapter :
            url.includes(story) ? details : home;
        return [{ status: 200 }, body];
    },
    arrayBufferToUTF8String: value => value,
    sleep: async () => {},
};
// Run without Node globals to catch dependencies unavailable in the reader.
const context = vm.createContext({ Application });
vm.runInContext(fs.readFileSync('bundles/0.9/stable/TruyenFull/index.js', 'utf8'), context);
const source = context.source.TruyenFull;
assert.equal((await source.getDiscoverSectionItems((await source.getDiscoverSections()).find(s => s.id === 'hot'))).items.length, 1);
const manga = await source.getMangaDetails(story);
assert.equal(manga.mangaInfo.primaryTitle, 'Truyện thử');
assert.equal(manga.mangaInfo.contentType, 'novel');
const chapters = await source.getChapters(manga);
assert.equal(chapters.length, 2);
const result = await source.getChapterDetails(chapters[0]);
assert.equal(result.type, 'html');
assert(result.html.includes('<p>Đoạn một.</p>'));

for (const [id, base, storyPath, chapterPath, listClass, contentClass] of [
    ['XaLoSach', 'https://xalosach.com', '/test-0.html', '/doc-truyen/test-chuong-1.html', 'chap-item', ''],
    ['TruyenHH', 'https://truyenhh.com', '/truyen/test/', '/truyen/test/chuong-1/', 'chuong-row', 'chuong-content'],
    ['TruyenYY', 'https://truyenyy.online', '/truyen/test', '/truyen/test/chuong-1', '', 'reader-text'],
]) {
    const content = contentClass ? 'class="' + contentClass + '"' : 'id="content_chap"';
    const story = '<h1>Truyện thử</h1><div class="' + listClass + '"><a href="' +
        chapterPath + '">Chương 1</a></div>';
    const app = {
        async scheduleRequest({ url }) {
            const section = { XaLoSach: 'Truyện Nổi Bật', TruyenHH: 'Đề cử hôm nay', TruyenYY: 'Đề cử tuần này' }[id];
            const body = url === base + chapterPath ? '<div ' + content + '><p>Đoạn thử.</p></div>' :
                url === base + storyPath ? story : '<section><h2>' + section + '</h2><a href="' +
                    storyPath + '">Truyện thử</a><a href="' + storyPath.replace('test', 'test2') + '">Truyện khác</a></section>';
            return [{ status: 200 }, body];
        },
        arrayBufferToUTF8String: value => value,
        sleep: async () => {},
    };
    const ctx = vm.createContext({ Application: app });
    vm.runInContext(fs.readFileSync('bundles/0.9/stable/' + id + '/index.js', 'utf8'), ctx);
    const novel = ctx.source[id];
    const section = (await novel.getDiscoverSections()).find(s => s.id === '0') || (await novel.getDiscoverSections())[0];
    assert.equal((await novel.getDiscoverSectionItems(section)).items.length, 2);
    const details = await novel.getMangaDetails(storyPath);
    assert.equal(details.mangaInfo.contentType, 'novel');
    assert.equal(new URL(details.mangaInfo.thumbnailUrl).protocol, 'https:');
    const list = await novel.getChapters(details);
    assert.equal(list.length, 1);
    assert((await novel.getChapterDetails(list[0])).html.includes('Đoạn thử.'));
}
// Real sites use CSS covers, sibling images and links without covers.
for (const [id, markup, expected] of [
    ['XaLoSach', '<div class="story_item_hot"><a class="story_img" href="/test-0.html" style="background-image: url(\'https://images.example.org/a.jpg\')"></a><a href="/test-0.html">Tên truyện</a></div>', 'https://images.example.org/a.jpg'],
    ['TruyenHH', '<div class="hero-inner"><div class="hero-cover"><img src="//images.example.org/b.jpg"></div><a href="/truyen/test/">Tên truyện</a></div>', 'https://images.example.org/b.jpg'],
    ['TruyenYY', '<li><a href="/truyen/test"><img src="/cover.jpg">Tên truyện</a></li>', 'https://truyenyy.online/cover.jpg'],
    ['TruyenFull', '<a href="/test/"><img src="/cover.jpg"><h3>Tên truyện</h3></a>', 'https://truyenfull.live/cover.jpg'],
]) {
    const app = {
        scheduleRequest: async () => [{ status: 200 }, id === 'TruyenFull' ? markup :
            '<section><h2>' + { XaLoSach: 'Truyện Nổi Bật', TruyenHH: 'Đề cử hôm nay', TruyenYY: 'Đề cử tuần này' }[id] +
            '</h2>' + markup + '</section>'],
        arrayBufferToUTF8String: x => x,
    };
    const context = vm.createContext({ Application: app });
    vm.runInContext(fs.readFileSync('bundles/0.9/stable/' + id + '/index.js', 'utf8'), context);
    const extension = context.source[id];
    const sections = await extension.getDiscoverSections();
    const section = id === 'TruyenFull' ? sections.find(s => s.id === 'hot') :
        id === 'TruyenYY' ? sections.find(s => s.id === '0') : sections[0];
    const items = (await extension.getDiscoverSectionItems(section)).items;
    assert.equal(items.length, 1, id);
    assert.equal(items[0].imageUrl, expected, id);
    assert.equal(new URL(items[0].imageUrl).protocol, 'https:');
}
console.log('Paperback 0.9 novel smoke tests passed.');
