import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { novelCatalog } from './novel-catalog.mjs';

// Compile HTML novel chapters with the newer SDK, then publish one combined catalogue.
const root = process.cwd();
const stage = path.join(root, '.bundle', 'paperback09-stage');
const output = path.join(root, 'bundles', '0.9', 'stable');
const version = '1.0.0-alpha.92';
const cli = path.join(stage, 'node_modules', '@paperback', 'toolchain', 'dist', 'cli.mjs');
const sdk = path.join(stage, 'node_modules', '@paperback', 'types', 'package.json');
const toolchain = path.join(stage, 'node_modules', '@paperback', 'toolchain', 'package.json');

function hasVersion(file) {
    return fs.existsSync(file) && JSON.parse(fs.readFileSync(file, 'utf8')).version === version;
}

function run(command, args, cwd) {
    const result = spawnSync(command, args, {
        cwd, stdio: 'inherit', shell: process.platform === 'win32' && command === 'npm.cmd',
    });
    if (result.error || result.status !== 0) throw result.error ?? new Error(command + ' failed');
}

fs.mkdirSync(stage, { recursive: true });
if (!hasVersion(sdk) || !hasVersion(toolchain) || !fs.existsSync(cli)) {
    run(process.platform === 'win32' ? 'npm.cmd' : 'npm', [
        'install', '--prefix', stage, '--no-save', '--package-lock=false', '--ignore-scripts',
        '--cache', path.join(root, '.bundle', 'npm-cache'),
        '@paperback/types@' + version, '@paperback/toolchain@' + version,
    ], root);
}

fs.mkdirSync(path.join(stage, 'src'), { recursive: true });
const novels = novelCatalog.map(source => source.id);
// The staging directory and published output can retain files from older builds.
for (const id of ['WikiTruyenViet', 'TruyenNet', 'MeTruyenChu']) {
    fs.rmSync(path.join(stage, 'src', id), { recursive: true, force: true });
    fs.rmSync(path.join(stage, 'bundles', id), { recursive: true, force: true });
    fs.rmSync(path.join(output, id), { recursive: true, force: true });
}
for (const base of [path.join(stage, 'src'), path.join(stage, 'bundles'), output]) {
    fs.rmSync(path.join(base, 'TruyenFull', 'static', 'covers'), { recursive: true, force: true });
}
for (const id of novels) {
    fs.cpSync(path.join(root, 'src', id), path.join(stage, 'src', id), { recursive: true });
}
fs.copyFileSync(path.join(root, 'src', 'novelCommon.ts'), path.join(stage, 'src', 'novelCommon.ts'));
fs.copyFileSync(path.join(root, 'src', 'novelImages.ts'), path.join(stage, 'src', 'novelImages.ts'));
fs.copyFileSync(path.join(root, 'src', 'epubParser.ts'), path.join(stage, 'src', 'epubParser.ts'));
fs.writeFileSync(path.join(stage, 'deno.json'), JSON.stringify({
    name: 'Dutch25 Novel (0.9)', description: 'Vietnamese novel sources for Paperback 0.9',
}));
run(process.execPath, [cli, 'bundle'], stage);
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.cpSync(path.join(stage, 'bundles'), output, { recursive: true });
const legacyManifest = JSON.parse(fs.readFileSync(path.join(root, 'bundles', 'versioning.json'), 'utf8'));
const manifestPath = path.join(output, 'versioning.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const modernIds = new Set(manifest.sources.map(source => source.id));
for (const source of legacyManifest.sources) {
    if (modernIds.has(source.id)) continue;
    fs.cpSync(path.join(root, 'bundles', source.id), path.join(output, source.id), { recursive: true });
    manifest.sources.push(source);
}
manifest.repository = { name: 'Dutch25 Extensions (0.9)', description: 'Vietnamese manga and novel sources' };
manifest.sources.sort((a, b) => a.id.localeCompare(b.id));
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
const novelMetadata = novelCatalog.map(entry => {
    const source = manifest.sources.find(item => item.id === entry.id);
    if (!source) throw new Error('Missing novel source: ' + entry.id);
    return {
        ...entry, name: source.name, version: source.version, language: source.language,
        contentRating: source.contentRating, badges: source.badges,
        chapterFormat: 'HTML',
        sections: ['Discover', 'Search', 'Details', 'Chapters', 'Reader'],
    };
});
fs.writeFileSync(path.join(output, 'novels.json'), JSON.stringify(novelMetadata, null, 2));
fs.copyFileSync(path.join(root, 'scripts', 'novels.html'), path.join(output, 'novels.html'));
const homePath = path.join(output, 'index.html');
const home = fs.readFileSync(homePath, 'utf8');
fs.writeFileSync(homePath, home.replace('</header>',
    '<a href="./novels.html" class="mt-4 text-blue-300 underline">Xem danh mục Novel</a></header>'));
console.log('Built combined Paperback 0.9 repository at bundles/0.9/stable');
