// Run against saved TruyenFull list pages to refresh the preview catalogue.
import fs from 'node:fs';
import vm from 'node:vm';
const folder = process.argv[2] || '.bundle/truyenfull-live';
const Application = {
    async scheduleRequest({ url }) {
        const name = new URL(url).pathname.split('/')[2];
        return [{ status: 200 }, fs.readFileSync(folder + '/' + name + '.html', 'utf8')];
    },
    arrayBufferToUTF8String: x => x,
};
const context = vm.createContext({ Application });
vm.runInContext(fs.readFileSync('bundles/0.9/stable/TruyenFull/index.js', 'utf8'), context);
const source = context.source.TruyenFull;
const books = new Map();
for (const section of await source.getDiscoverSections()) {
    for (const item of (await source.getDiscoverSectionItems(section)).items) {
        books.set(item.mangaId, { path: item.mangaId, title: item.title });
    }
}
fs.writeFileSync('src/TruyenFull/cover-catalog.json', JSON.stringify([...books.values()], null, 2) + '\n');
console.log('Collected', books.size, 'titles');
