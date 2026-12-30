import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

for (const id of ['TruyenFull', 'TruyenYY', 'TruyenHH', 'XaLoSach']) {
    const app = {
        arrayBufferToUTF8String: x => x,
        async scheduleRequest({ url }) {
            const u = new URL(url);
            const path = u.pathname;
            const page = Number(u.searchParams.get('p') || path.match(/(?:\/page\/|\/P|trang-)(\d+)/)?.[1] || 1);
            const story = id === 'XaLoSach' ? '/truyen-thu-' + page + '-0.html' :
                id === 'TruyenFull' ? '/truyen-thu-' + page + '/' : '/truyen/test-' + page + (id === 'TruyenHH' ? '/' : '');
            let next;
            if (id === 'XaLoSach') next = path.replace(/\/P\d+\//, '/').replace('/the-loai/', '/the-loai/P' + (page + 1) + '/');
            else if (id === 'TruyenHH') next = path.replace(/page\/\d+\/$/, '') + 'page/' + (page + 1) + '/';
            else if (id === 'TruyenYY') next = path + '?p=' + (page + 1);
            else next = path + 'trang-' + (page + 1) + '/';
            return [{ status: 200 }, '<a href="' + story + '"><img src="/cover.jpg"><h3>Truyện ' + page +
                '</h3></a><a href="' + next + '">Tiếp</a>'];
        },
    };
    const context = vm.createContext({ Application: app });
    vm.runInContext(fs.readFileSync('bundles/0.9/stable/' + id + '/index.js', 'utf8'), context);
    const source = context.source[id];
    for (const selector of ['getDiscoverSections', 'getDiscoverSectionItems', 'getViewMoreItems',
        'getSearchResults', 'getMangaDetails', 'getChapters', 'getChapterDetails']) {
        assert(Object.hasOwn(source, selector) && typeof source[selector] === 'function', id + ' ' + selector);
    }
    for (const section of await source.getDiscoverSections()) {
        if (section.id === 'adaptations' || section.id === 'genres') continue;
        const first = await source.getDiscoverSectionItems(section);
        assert(first.items.length && first.metadata, id + ' ' + section.title + ' missing next page');
        const second = await source.getDiscoverSectionItems(section, first.metadata);
        const legacy = await source.getViewMoreItems(section.id, first.metadata);
        assert(second.items.length && second.items[0].mangaId !== first.items[0].mangaId, id + ' repeated page');
        assert.equal(legacy.items[0].mangaId, second.items[0].mangaId);
    }
    console.log('PASS selectors and pagination', id);
}
