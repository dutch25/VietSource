import fs from 'node:fs';
import vm from 'node:vm';

const app = {
    arrayBufferToUTF8String: x => x,
    sleep: seconds => new Promise(resolve => setTimeout(resolve, seconds * 1000)),
    async scheduleRequest({ url }) {
        const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
        return [{ status: r.status }, await r.text()];
    },
};
let failures = 0;
for (const id of ['TruyenFull', 'TruyenYY', 'TruyenHH', 'XaLoSach']) {
    if (process.env.NOVEL_TEST_SOURCE && process.env.NOVEL_TEST_SOURCE !== id) continue;
    const ctx = vm.createContext({ Application: app });
    vm.runInContext(fs.readFileSync('bundles/0.9/stable/' + id + '/index.js', 'utf8'), ctx);
    const source = ctx.source[id];
    for (const section of await source.getDiscoverSections()) {
        if (process.env.NOVEL_TEST_SECTION && process.env.NOVEL_TEST_SECTION !== section.title) continue;
        if (section.id === 'adaptations') continue;
        try {
            const first = await source.getDiscoverSectionItems(section);
            if (!first.items.length) throw Error('Empty first page');
            if (!first.metadata) throw Error('No next page');
            const second = await source.getDiscoverSectionItems(section, first.metadata);
            const ids = new Set(first.items.map(x => x.mangaId));
            if (!second.items.some(x => !ids.has(x.mangaId))) throw Error('Repeated page');
            console.log('PASS', id, section.title, first.items.length, second.items.length);
        } catch (error) {
            failures++;
            console.log('FAIL', id, section.title, error.message);
        }
    }
}
if (failures) process.exitCode = 1;
