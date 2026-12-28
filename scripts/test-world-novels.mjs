import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const manifest = JSON.parse(fs.readFileSync('bundles/0.9/stable/versioning.json', 'utf8'));
for (const id of ['ProjectGutenberg', 'WikiTruyenViet', 'TruyenNet', 'MeTruyenChu']) {
    assert(!manifest.sources.some(s => s.id === id), id + ' should be removed');
}
function load(id, Application) {
    const context = vm.createContext({ Application });
    vm.runInContext(fs.readFileSync('bundles/0.9/stable/' + id + '/index.js', 'utf8'), context);
    return context.source[id];
}
const yy = load('TruyenYY', {
    arrayBufferToUTF8String: x => x,
    async scheduleRequest({ url }) {
        const first = new URL(url).searchParams.get('p') ? 21 : 1;
        const html = Array.from({ length: 20 }, (_, i) =>
            '<a href="/truyen/test-' + (first + i) + '"><img src="/cover.jpg">Truyện ' + (first + i) + '</a>').join('') +
            '<a href="/danh-sach/chon-loc?p=' + (first === 1 ? 2 : 3) + '">Tiếp</a>';
        return [{ status: 200 }, html];
    },
});
const first = await yy.getViewMoreItems('0');
assert.equal(first.items.length, 20);
assert.equal(first.metadata, 2);
const second = await yy.getDiscoverSectionItems((await yy.getDiscoverSections()).find(s => s.id === '0'), first.metadata);
assert.equal(second.items.length, 20);
assert.notEqual(first.items[0].mangaId, second.items[0].mangaId);
const full = load('TruyenFull', {});
const section = (await full.getDiscoverSections()).find(s => s.id === 'adaptations');
const books = (await full.getDiscoverSectionItems(section)).items;
assert(books.some(b => b.title === 'Đấu Phá Thương Khung'));
assert(books.every(b => b.imageUrl.startsWith('https://dutch25.github.io/VietSource/0.9/stable/TruyenFull/static/real-covers/')));
const pagedFull = load('TruyenFull', {
    arrayBufferToUTF8String: x => x, sleep: async () => {},
    async scheduleRequest({ url }) {
        const second = url.includes('trang-2');
        return [{ status: 200 }, '<ul class="list-chapter"><li><a href="/test/chuong-' +
            (second ? 2 : 1) + '/">Chương ' + (second ? 2 : 1) + '</a></li></ul>' +
            (second ? '' : '<a href="https://truyenfull.live/test/trang-2/#list-chapter">Trang tiếp</a>')];
    },
});
assert.equal((await pagedFull.getChapters({ mangaId: '/test/' })).length, 2);
console.log('TruyenFull adaptations and TruyenYY pagination tests passed.');
