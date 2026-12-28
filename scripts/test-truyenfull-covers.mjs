import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const catalog = JSON.parse(fs.readFileSync('src/TruyenFull/cover-catalog.json', 'utf8'));
const context = vm.createContext({ Application: {
    scheduleRequest: async () => [{ status: 200 }, '<h3><a href="' + catalog[0].path + '">Tên</a></h3>'],
    arrayBufferToUTF8String: x => x,
} });
vm.runInContext(fs.readFileSync('bundles/0.9/stable/TruyenFull/index.js', 'utf8'), context);
const source = context.source.TruyenFull;
const search = await source.getSearchResults({ title: 'test' }, undefined);
assert.equal(search.items.length, 1);
assert(search.items[0].imageUrl.endsWith('/' + catalog[0].path.slice(1, -1) + '.png'));
for (const book of [...catalog, { path: '/default/' }]) {
    const file = 'bundles/0.9/stable/TruyenFull/static/covers/' + book.path.slice(1, -1) + '.png';
    assert(fs.existsSync(file), 'Missing bundled preview: ' + file);
    assert.equal(fs.readFileSync(file).subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
}
console.log('TruyenFull preview assets verified:', catalog.length);
