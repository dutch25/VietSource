import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const app = {
    arrayBufferToUTF8String: x => x,
    sleep: s => new Promise(resolve => setTimeout(resolve, s * 1000)),
    async scheduleRequest({ url }) {
        const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
        return [{ status: r.status }, await r.text()];
    },
};
async function checkImage(url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
    assert(r.ok && r.headers.get('content-type')?.startsWith('image/'), 'Image unavailable: ' + url);
    await r.body?.cancel();
}
for (const id of ['TruyenFull', 'TruyenYY']) {
    const ctx = vm.createContext({ Application: app });
    vm.runInContext(fs.readFileSync('bundles/0.9/stable/' + id + '/index.js', 'utf8'), ctx);
    const source = ctx.source[id];
    for (const section of await source.getDiscoverSections()) {
        const first = await source.getDiscoverSectionItems(section);
        assert(first.items.length, section.title);
        const images = section.id === 'adaptations' ? first.items : first.items.slice(0, 2);
        for (const item of images) await checkImage(item.imageUrl);
        if (section.id !== 'adaptations') {
            assert(first.metadata, section.title + ' has no next page');
            const next = await source.getDiscoverSectionItems(section, first.metadata);
            assert(next.items.some(x => !first.items.some(y => x.mangaId === y.mangaId)), section.title + ' repeats');
        }
        console.log('PASS', id, section.title, first.items.length);
    }
}
