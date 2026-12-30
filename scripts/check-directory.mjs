import fs from 'node:fs';
import path from 'node:path';

const cwd = process.cwd();
const srcDir = path.join(cwd, 'src');
const versioningPath = path.join(cwd, 'bundles', '0.9', 'stable', 'versioning.json');
const outDir = path.join(cwd, 'bundles', 'directory');
const outPath = path.join(outDir, 'status.json');

const USER_AGENT =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function extractBaseUrl(sourceId) {
    const dir = path.join(srcDir, sourceId);
    if (!fs.existsSync(dir)) return '';
    const files = fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.ts'))
        .sort((a, b) => {
            const score = (n) => (n.includes('Setting') ? 0 : n === 'main.ts' ? 1 : 2);
            return score(a) - score(b);
        });

    const patterns = [
        /(?:DEFAULT_BASE_URL|BASE_URL|BASE)\s*=\s*['"](https?:\/\/[^'"]+)['"]/,
        /base\s*:\s*['"](https?:\/\/[^'"]+)['"]/,
        /baseUrl\s*:\s*['"](https?:\/\/[^'"]+)['"]/,
    ];

    for (const pattern of patterns) {
        for (const file of files) {
            const text = fs.readFileSync(path.join(dir, file), 'utf8');
            const m = text.match(pattern);
            if (m?.[1]) return m[1].replace(/\/+$/, '');
        }
    }

    for (const file of files) {
        const text = fs.readFileSync(path.join(dir, file), 'utf8');
        const m = text.match(/https?:\/\/[a-zA-Z0-9.-]+(?:\/[^\s'"`)]*)?/);
        if (m?.[0]) {
            try {
                return new URL(m[0]).origin;
            } catch {
                // ignore invalid url
            }
        }
    }
    return '';
}

function classifyCategory(source) {
    if (source.contentRating === 'ADULT') return '18+ / Adult';
    const badges = (source.badges || []).map((b) => (b.label || '').toLowerCase());
    if (badges.includes('novel') || badges.includes('epub->html')) return 'Novel / EPUB';
    return 'Manga / Comics';
}

function extractCanonicalOrigin(html, fallbackOrigin) {
    const linkMatch =
        html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i) ||
        html.match(/<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i);
    if (!linkMatch?.[1]) return '';
    try {
        const url = new URL(linkMatch[1], fallbackOrigin);
        if (url.protocol === 'http:' || url.protocol === 'https:') {
            return url.origin;
        }
    } catch {
        // ignore
    }
    return '';
}

async function checkSite(url) {
    if (!url) {
        return {
            status: 'unknown',
            httpCode: 0,
            finalUrl: '',
            latencyMs: 0,
            note: 'No baseUrl found',
        };
    }

    const start = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);

    try {
        const res = await fetch(url, {
            method: 'GET',
            redirect: 'follow',
            signal: controller.signal,
            headers: {
                'User-Agent': USER_AGENT,
                Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
            },
        });
        const latencyMs = Date.now() - start;
        const html = await res.text();
        const server = (res.headers.get('server') || '').toLowerCase();
        const cfMitigated = res.headers.get('cf-mitigated') || '';

        const initialOrigin = new URL(url).origin;
        let finalOrigin = initialOrigin;
        try {
            finalOrigin = new URL(res.url).origin;
        } catch {
            // keep initial
        }

        const isCfChallenge =
            cfMitigated === 'challenge' ||
            (server.includes('cloudflare') &&
                (res.status === 403 ||
                    res.status === 503 ||
                    /Just a moment\.\.\.|cf-turnstile|Enable JavaScript and cookies to continue/i.test(html)));

        if (isCfChallenge) {
            return {
                status: 'cloudflare',
                httpCode: res.status,
                finalUrl: res.url || url,
                latencyMs,
                note: `Cloudflare challenge (HTTP ${res.status})`,
            };
        }

        const canonicalOrigin = res.ok ? extractCanonicalOrigin(html, finalOrigin) : '';
        const effectiveOrigin =
            finalOrigin !== initialOrigin
                ? finalOrigin
                : canonicalOrigin && canonicalOrigin !== initialOrigin
                  ? canonicalOrigin
                  : initialOrigin;

        if (res.ok && effectiveOrigin !== initialOrigin) {
            return {
                status: 'redirected',
                httpCode: res.status,
                finalUrl: effectiveOrigin,
                latencyMs,
                note: `Redirect -> ${effectiveOrigin}`,
            };
        }

        if (res.ok) {
            return {
                status: 'online',
                httpCode: res.status,
                finalUrl: res.url || url,
                latencyMs,
                note: 'OK',
            };
        }

        return {
            status: 'down',
            httpCode: res.status,
            finalUrl: res.url || url,
            latencyMs,
            note: `HTTP ${res.status}`,
        };
    } catch (err) {
        const latencyMs = Date.now() - start;
        const msg = err?.name === 'AbortError' ? 'Timeout (10s)' : err?.cause?.code || err?.message || 'Fetch error';
        return {
            status: 'down',
            httpCode: 0,
            finalUrl: url,
            latencyMs,
            note: String(msg),
        };
    } finally {
        clearTimeout(timer);
    }
}

async function runPool(items, concurrency, fn) {
    const results = new Array(items.length);
    let idx = 0;
    async function worker() {
        while (idx < items.length) {
            const current = idx++;
            results[current] = await fn(items[current], current);
        }
    }
    await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
    return results;
}

async function main() {
    const versioning = JSON.parse(fs.readFileSync(versioningPath, 'utf8'));
    const rawSources = versioning.sources || [];

    const checked = await runPool(rawSources, 6, async (src) => {
        const baseUrl = extractBaseUrl(src.id);
        const probe = await checkSite(baseUrl);
        return {
            id: src.id,
            name: src.name,
            version: src.version,
            language: src.language || 'vi',
            contentRating: src.contentRating || 'SAFE',
            category: classifyCategory(src),
            description: src.description || '',
            baseUrl,
            finalUrl: probe.finalUrl,
            status: probe.status,
            httpCode: probe.httpCode,
            latencyMs: probe.latencyMs,
            note: probe.note,
        };
    });

    const summary = {
        online: checked.filter((s) => s.status === 'online').length,
        redirected: checked.filter((s) => s.status === 'redirected').length,
        cloudflare: checked.filter((s) => s.status === 'cloudflare').length,
        down: checked.filter((s) => s.status === 'down' || s.status === 'unknown').length,
    };

    fs.mkdirSync(outDir, { recursive: true });
    const templatePath = path.join(cwd, 'scripts', 'directory.html');
    if (fs.existsSync(templatePath)) {
        fs.copyFileSync(templatePath, path.join(outDir, 'index.html'));
    }
    fs.writeFileSync(
        outPath,
        JSON.stringify(
            {
                generatedAt: new Date().toISOString(),
                total: checked.length,
                summary,
                sources: checked,
            },
            null,
            2
        ),
        'utf8'
    );

    console.log(`Checked ${checked.length} sources -> ${JSON.stringify(summary)}`);
    for (const s of checked) {
        console.log(`- [${s.status}] ${s.id} (${s.baseUrl}) -> ${s.note} (${s.latencyMs}ms)`);
    }
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
