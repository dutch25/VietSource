import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

function load(id, Application) {
    const context = vm.createContext({ Application });
    vm.runInContext(fs.readFileSync('bundles/0.9/stable/' + id + '/index.js', 'utf8'), context);
    return context.source[id];
}
const wiki = load('WikiTruyenViet', {
    sleep: async () => {}, arrayBufferToUTF8String: x => x,
    async scheduleRequest({ url }) {
        const query = new URL(url).searchParams;
        const title = query.get('page');
        const result = query.get('action') === 'parse' ? { parse: { text: title.includes('/') ?
            '<div class="mw-parser-output"><p>Nội dung chương.</p></div>' :
            '<div class="mw-parser-output"><a href="/wiki/Truyện/I">I</a></div>' } } :
            { query: { pages: [{ title: 'Truyện' }] } };
        return [{ status: 200 }, JSON.stringify(result)];
    },
});
const viDetails = await wiki.getMangaDetails('Truyện');
const viChapters = await wiki.getChapters(viDetails);
assert.equal(viChapters.length, 1);
assert((await wiki.getChapterDetails(viChapters[0])).html.includes('Nội dung chương.'));

const gutenberg = load('ProjectGutenberg', {
    arrayBufferToUTF8String: x => x,
    async scheduleRequest({ url }) {
        const html = url.endsWith('.html.images') ?
            '<body><h2>Chapter I.</h2><p>First.</p><h2>Chapter II.</h2><p>Second.</p></body>' :
            '<h1 id="book_title">Example</h1><a href="/ebooks/1342.epub3.images">EPUB</a>';
        return [{ status: 200 }, html];
    },
});
const enDetails = await gutenberg.getMangaDetails('1342');
const enChapters = await gutenberg.getChapters(enDetails);
assert.equal(enChapters.length, 3);
assert((await gutenberg.getChapterDetails(enChapters[0])).html.includes('Second.'));
const epub = await gutenberg.getChapterDetails(enChapters[2]);
assert.equal(epub.type, 'file');
assert.equal(epub.format, 'epub');
assert(epub.request.url.endsWith('.epub3.images'));
console.log('World novel HTML and EPUB tests passed.');
