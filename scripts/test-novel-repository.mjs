import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const manifest = JSON.parse(fs.readFileSync('bundles/0.9/stable/versioning.json', 'utf8'));
assert.equal(manifest.builtWith.types, '1.0.0-alpha.92');
assert.equal(manifest.sources[0].id, 'TruyenFull');
assert(manifest.sources[0].badges.some(badge => badge.label === 'Novel'));

const story = '/truyen/test-123/';
const home = '<a href="' + story + '"><img src="/cover.jpg" alt="Truyện thử"></a>';
const details = '<h1>Truyện thử</h1><div id="list-chapter">' +
    '<a href="/chuong/test-chuong-1/">Chương 1</a></div>' +
    '<div class="pagination"><a href="' + story + '?chapter_page=2">2</a></div>';
const second = '<div id="list-chapter"><a href="/chuong/test-chuong-2/">Chương 2</a></div>';
const chapter = '<div id="chapter-c"><p>Đoạn một.</p><p>Đoạn hai.</p></div>';
const Application = {
    async scheduleRequest({ url }) {
        const body = url.includes('/chuong/') ? chapter : url.includes('chapter_page=2') ? second :
            url.includes(story) ? details : home;
        return [{ status: 200 }, body];
    },
    arrayBufferToUTF8String: value => value,
};
// Run without Node globals to catch dependencies unavailable in the reader.
const context = vm.createContext({ Application });
vm.runInContext(fs.readFileSync('bundles/0.9/stable/TruyenFull/index.js', 'utf8'), context);
const source = context.source.TruyenFull;
assert.equal((await source.getDiscoverSectionItems({ id: 'latest' })).items.length, 1);
const manga = await source.getMangaDetails(story);
assert.equal(manga.mangaInfo.primaryTitle, 'Truyện thử');
const chapters = await source.getChapters(manga);
assert.equal(chapters.length, 2);
const result = await source.getChapterDetails(chapters[0]);
assert.equal(result.type, 'html');
assert(result.html.includes('<p>Đoạn một.</p>'));
console.log('Paperback 0.9 novel smoke tests passed.');
