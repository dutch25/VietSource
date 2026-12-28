import fs from 'node:fs';
import vm from 'node:vm';
const app = {
    arrayBufferToUTF8String: x => x,
    sleep: s => new Promise(resolve => setTimeout(resolve, s * 1000)),
    async scheduleRequest({ url }) {
        const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return [{ status: response.status }, await response.text()];
    },
};
const cases = {
    TruyenFull: ['/truyen-dau-pha-thuong-khung/', '/the-gioi-hoan-my/', '/linh-vu-thien-ha/'],
    TruyenYY: ['/truyen/dau-pha-thuong-khung',
        '/truyen/linh-vu-thien-ha', '/truyen/muc-than-ky', '/truyen/bach-luyen-thanh-than'],
};
let failures = 0;
for (const [id, paths] of Object.entries(cases)) {
    if (process.env.NOVEL_TEST_SOURCE && process.env.NOVEL_TEST_SOURCE !== id) continue;
    const context = vm.createContext({ Application: app });
    vm.runInContext(fs.readFileSync('bundles/0.9/stable/' + id + '/index.js', 'utf8'), context);
    const source = context.source[id];
    for (const path of paths) {
        if (process.env.NOVEL_TEST_PATH && process.env.NOVEL_TEST_PATH !== path) continue;
        try {
            const book = await source.getMangaDetails(path);
            const chapters = await source.getChapters(book);
            if (!chapters.length) throw new Error('Empty chapter list');
            const samples = [chapters[0], chapters[Math.floor(chapters.length / 2)], chapters[chapters.length - 1]];
            for (const chapter of samples) {
                const reader = await source.getChapterDetails(chapter);
                if (reader.html.length < 1000) throw new Error('Short chapter ' + chapter.chapNum);
            }
            const image = await fetch(book.mangaInfo.thumbnailUrl, { signal: AbortSignal.timeout(20000) });
            if (!image.ok || !image.headers.get('content-type')?.startsWith('image/')) throw new Error('Cover unavailable');
            await image.body?.cancel();
            console.log('PASS', id, path, chapters.length);
        } catch (error) {
            failures++;
            console.log('FAIL', id, path, error.message);
        }
    }
}
if (failures) process.exitCode = 1;
