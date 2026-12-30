import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const cwd = process.cwd();
const isWin = process.platform === 'win32';
const binName = isWin ? 'paperback-cli.cmd' : 'paperback-cli';
const binPath = path.join(cwd, 'node_modules', '.bin', binName);

const bundlesDir = path.join(cwd, 'bundles');
const backup08Dir = path.join(cwd, '.tmp-bundles-0.8');
const bundles08Dir = path.join(bundlesDir, '0.8');

if (fs.existsSync(bundles08Dir)) {
    fs.rmSync(backup08Dir, { recursive: true, force: true });
    fs.cpSync(bundles08Dir, backup08Dir, { recursive: true });
}

const res = spawnSync(binPath, ['bundle', ...process.argv.slice(2)], {
    cwd,
    stdio: 'inherit',
    shell: isWin,
});

if (fs.existsSync(backup08Dir)) {
    fs.rmSync(bundles08Dir, { recursive: true, force: true });
    fs.cpSync(backup08Dir, bundles08Dir, { recursive: true });
    fs.rmSync(backup08Dir, { recursive: true, force: true });
}

const versioningPath = path.join(bundlesDir, 'versioning.json');
const indexHtmlPath = path.join(bundlesDir, 'index.html');

// @paperback/toolchain@1.0.0-alpha.64 has a Windows ESM pathToFileURL bug in Generate Versioning File.
// On Linux/macOS it succeeds natively; on Windows we complete versioning.json + index.html if needed.
if (res.status !== 0) {
    const entries = fs.existsSync(bundlesDir) ? fs.readdirSync(bundlesDir) : [];
    const hasBundledSources = entries.some((entry) =>
        fs.existsSync(path.join(bundlesDir, entry, 'info.json'))
    );
    if (!hasBundledSources) {
        process.exit(res.status ?? 1);
    }

    const cliPkg = JSON.parse(
        fs.readFileSync(path.join(cwd, 'node_modules/@paperback/toolchain/package.json'), 'utf8')
    );
    const typesPkg = JSON.parse(
        fs.readFileSync(path.join(cwd, 'node_modules/@paperback/types/package.json'), 'utf8')
    );
    const projectPkg = JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8'));

    const sources = [];
    for (const entry of entries.sort()) {
        const infoPath = path.join(bundlesDir, entry, 'info.json');
        if (fs.existsSync(infoPath)) {
            sources.push(JSON.parse(fs.readFileSync(infoPath, 'utf8')));
        }
    }

    const versioning = {
        buildTime: new Date().toISOString(),
        builtWith: {
            toolchain: cliPkg.version,
            types: typesPkg.version,
        },
        repository: {
            name: projectPkg.repositoryName ?? projectPkg.name ?? 'Paperback Extension Repository',
            description: projectPkg.description ?? 'An extension repository for Paperback',
        },
        sources,
    };

    fs.writeFileSync(versioningPath, JSON.stringify(versioning, null, 2));

    const homepageSrc = path.join(cwd, 'node_modules/@paperback/toolchain/lib/homepage/index.html');
    if (fs.existsSync(homepageSrc)) {
        fs.copyFileSync(homepageSrc, indexHtmlPath);
    }
    console.log(`Generated versioning.json (${sources.length} sources) and index.html.`);
}

await import('./build-novel-repository.mjs');
