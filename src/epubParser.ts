import { parse } from 'parse5';

interface ZipEntry {
    name: string;
    method: number;
    compressedSize: number;
    uncompressedSize: number;
    localHeaderOffset: number;
}

export interface EpubChapter {
    index: number;
    href: string;
    title: string;
    html: string;
}

function u16(b: Uint8Array, i: number): number {
    return b[i] | (b[i + 1] << 8);
}

function u32(b: Uint8Array, i: number): number {
    return (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
}

function decodeUtf8(bytes: Uint8Array): string {
    if (typeof TextDecoder !== 'undefined') {
        return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    }
    let out = '';
    for (let i = 0; i < bytes.length; ) {
        const c = bytes[i++];
        if (c < 0x80) {
            out += String.fromCharCode(c);
        } else if ((c & 0xe0) === 0xc0 && i < bytes.length) {
            out += String.fromCharCode(((c & 0x1f) << 6) | (bytes[i++] & 0x3f));
        } else if ((c & 0xf0) === 0xe0 && i + 1 < bytes.length) {
            out += String.fromCharCode(((c & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f));
        } else if ((c & 0xf8) === 0xf0 && i + 2 < bytes.length) {
            const cp = ((c & 0x07) << 18) | ((bytes[i++] & 0x3f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
            out += String.fromCodePoint(cp);
        }
    }
    return out;
}

// Pure-JS RFC 1951 DEFLATE (inflateRaw) for JavaScriptCore / Node without zlib
const LEN_BASE = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
const LEN_EXTRA = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
const DIST_BASE = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
const DIST_EXTRA = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
const CL_ORDER = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];

interface HuffTable {
    maxBits: number;
    counts: Int32Array;
    symbols: Int32Array;
}

function buildHuffman(lengths: number[]): HuffTable {
    let maxBits = 0;
    for (const l of lengths) if (l > maxBits) maxBits = l;
    const counts = new Int32Array(maxBits + 1);
    for (const l of lengths) if (l > 0) counts[l]++;
    const offsets = new Int32Array(maxBits + 1);
    let total = 0;
    for (let bits = 1; bits <= maxBits; bits++) {
        offsets[bits] = total;
        total += counts[bits];
    }
    const symbols = new Int32Array(total);
    for (let sym = 0; sym < lengths.length; sym++) {
        const l = lengths[sym];
        if (l > 0) symbols[offsets[l]++] = sym;
    }
    return { maxBits, counts, symbols };
}

const FIXED_LIT = (() => {
    const l = new Array<number>(288);
    for (let i = 0; i <= 143; i++) l[i] = 8;
    for (let i = 144; i <= 255; i++) l[i] = 9;
    for (let i = 256; i <= 279; i++) l[i] = 7;
    for (let i = 280; i <= 287; i++) l[i] = 8;
    return buildHuffman(l);
})();

const FIXED_DIST = buildHuffman(new Array<number>(32).fill(5));

export function inflateRaw(src: Uint8Array, expectedSize = 0): Uint8Array {
    let bitPos = 0;
    const readBits = (n: number): number => {
        let val = 0;
        for (let i = 0; i < n; i++) {
            const byteIdx = bitPos >> 3;
            const bit = (src[byteIdx] >> (bitPos & 7)) & 1;
            val |= bit << i;
            bitPos++;
        }
        return val;
    };
    const decodeSym = (t: HuffTable): number => {
        let code = 0, first = 0, index = 0;
        for (let len = 1; len <= t.maxBits; len++) {
            code |= (src[bitPos >> 3] >> (bitPos & 7)) & 1;
            bitPos++;
            const count = t.counts[len];
            if (code - count < first) return t.symbols[index + (code - first)];
            index += count;
            first = (first + count) << 1;
            code <<= 1;
        }
        throw new Error('Invalid Huffman code');
    };

    const out: number[] = expectedSize > 0 ? [] : [];
    let bfinal = 0;
    while (!bfinal) {
        bfinal = readBits(1);
        const btype = readBits(2);
        if (btype === 0) {
            bitPos = (bitPos + 7) & ~7;
            const p = bitPos >> 3;
            const len = u16(src, p);
            bitPos += 32;
            const start = p + 4;
            for (let i = 0; i < len; i++) out.push(src[start + i]);
            bitPos += len * 8;
        } else if (btype === 1 || btype === 2) {
            let litTable = FIXED_LIT;
            let distTable = FIXED_DIST;
            if (btype === 2) {
                const hlit = readBits(5) + 257;
                const hdist = readBits(5) + 1;
                const hclen = readBits(4) + 4;
                const clLens = new Array<number>(19).fill(0);
                for (let i = 0; i < hclen; i++) clLens[CL_ORDER[i]] = readBits(3);
                const clTable = buildHuffman(clLens);
                const allLens: number[] = [];
                while (allLens.length < hlit + hdist) {
                    const sym = decodeSym(clTable);
                    if (sym < 16) {
                        allLens.push(sym);
                    } else if (sym === 16) {
                        const prev = allLens[allLens.length - 1] ?? 0;
                        const rep = 3 + readBits(2);
                        for (let r = 0; r < rep; r++) allLens.push(prev);
                    } else if (sym === 17) {
                        const rep = 3 + readBits(3);
                        for (let r = 0; r < rep; r++) allLens.push(0);
                    } else {
                        const rep = 11 + readBits(7);
                        for (let r = 0; r < rep; r++) allLens.push(0);
                    }
                }
                litTable = buildHuffman(allLens.slice(0, hlit));
                distTable = buildHuffman(allLens.slice(hlit));
            }
            while (true) {
                const sym = decodeSym(litTable);
                if (sym < 256) {
                    out.push(sym);
                } else if (sym === 256) {
                    break;
                } else {
                    const li = sym - 257;
                    const len = LEN_BASE[li] + readBits(LEN_EXTRA[li]);
                    const di = decodeSym(distTable);
                    const dist = DIST_BASE[di] + readBits(DIST_EXTRA[di]);
                    const base = out.length - dist;
                    for (let i = 0; i < len; i++) out.push(out[base + i]);
                }
            }
        } else {
            throw new Error('Invalid DEFLATE block type');
        }
    }
    return new Uint8Array(out);
}

function readZipEntries(buf: Uint8Array): Map<string, ZipEntry> {
    let eocd = -1;
    const minOff = Math.max(0, buf.length - 65558);
    for (let i = buf.length - 22; i >= minOff; i--) {
        if (u32(buf, i) === 0x06054b50) {
            eocd = i;
            break;
        }
    }
    if (eocd < 0) throw new Error('Invalid EPUB/ZIP archive');

    const totalEntries = u16(buf, eocd + 10);
    let offset = u32(buf, eocd + 16);
    const entries = new Map<string, ZipEntry>();

    for (let i = 0; i < totalEntries && offset + 46 <= buf.length; i++) {
        if (u32(buf, offset) !== 0x02014b50) break;
        const method = u16(buf, offset + 10);
        const compressedSize = u32(buf, offset + 20);
        const uncompressedSize = u32(buf, offset + 24);
        const nameLen = u16(buf, offset + 28);
        const extraLen = u16(buf, offset + 30);
        const commentLen = u16(buf, offset + 32);
        const localHeaderOffset = u32(buf, offset + 42);
        const name = decodeUtf8(buf.subarray(offset + 46, offset + 46 + nameLen));
        entries.set(name, { name, method, compressedSize, uncompressedSize, localHeaderOffset });
        offset += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
}

function extractEntry(buf: Uint8Array, entry: ZipEntry): Uint8Array {
    const lh = entry.localHeaderOffset;
    if (u32(buf, lh) !== 0x04034b50) throw new Error('Invalid local ZIP header');
    const nameLen = u16(buf, lh + 26);
    const extraLen = u16(buf, lh + 28);
    const dataStart = lh + 30 + nameLen + extraLen;
    const raw = buf.subarray(dataStart, dataStart + entry.compressedSize);
    if (entry.method === 0) return raw;
    if (entry.method === 8) return inflateRaw(raw, entry.uncompressedSize);
    throw new Error(`Unsupported ZIP compression method: ${entry.method}`);
}

function escapeXml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function nodeText(node: any, reading = false): string {
    if (!node) return '';
    if (node.nodeName === '#text') return node.value ?? '';
    if (['script', 'style', 'noscript'].includes(node.tagName ?? '')) return '';
    if (reading && node.tagName === 'br') return '\n';
    const joined = (node.childNodes ?? []).map((c: any) => nodeText(c, reading)).join('');
    return reading && ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'li'].includes(node.tagName ?? '')
        ? joined + '\n'
        : joined;
}

function findFirst(node: any, tag: string): any {
    const stack = [node];
    while (stack.length) {
        const cur = stack.pop();
        if (cur?.tagName === tag) return cur;
        const children = cur?.childNodes ?? [];
        for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
    }
    return undefined;
}

function resolveRelative(baseDir: string, href: string): string {
    const clean = decodeURIComponent(href.split('#')[0].split('?')[0]);
    if (!baseDir) return clean.replace(/^\/+/, '');
    const parts = (baseDir + '/' + clean).split('/');
    const out: string[] = [];
    for (const p of parts) {
        if (!p || p === '.') continue;
        if (p === '..') out.pop();
        else out.push(p);
    }
    return out.join('/');
}

export function parseEpub(buf: Uint8Array): EpubChapter[] {
    const entries = readZipEntries(buf);
    const containerEntry = entries.get('META-INF/container.xml');
    if (!containerEntry) throw new Error('EPUB missing META-INF/container.xml');

    const containerXml = decodeUtf8(extractEntry(buf, containerEntry));
    const opfMatch = containerXml.match(/full-path\s*=\s*["']([^"']+)["']/i);
    if (!opfMatch) throw new Error('EPUB missing rootfile OPF path');

    const opfPath = opfMatch[1];
    const opfEntry = entries.get(opfPath);
    if (!opfEntry) throw new Error(`EPUB missing OPF: ${opfPath}`);

    const opfXml = decodeUtf8(extractEntry(buf, opfEntry));
    const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/')) : '';

    const manifest = new Map<string, { href: string; mediaType: string }>();
    for (const m of opfXml.matchAll(/<item\b([^>]+)>/gi)) {
        const attrs = m[1];
        const id = (attrs.match(/\bid\s*=\s*["']([^"']+)["']/i) ?? [])[1];
        const href = (attrs.match(/\bhref\s*=\s*["']([^"']+)["']/i) ?? [])[1];
        const mediaType = (attrs.match(/\bmedia-type\s*=\s*["']([^"']+)["']/i) ?? [])[1] ?? '';
        if (id && href) manifest.set(id, { href, mediaType });
    }

    const spineIds: string[] = [];
    for (const m of opfXml.matchAll(/<itemref\b([^>]+)>/gi)) {
        const idref = (m[1].match(/\bidref\s*=\s*["']([^"']+)["']/i) ?? [])[1];
        if (idref) spineIds.push(idref);
    }

    const chapters: EpubChapter[] = [];
    for (const idref of spineIds) {
        const item = manifest.get(idref);
        if (!item) continue;
        if (item.mediaType && !/html|xhtml|xml/i.test(item.mediaType)) continue;

        const entryPath = resolveRelative(opfDir, item.href);
        const entry = entries.get(entryPath);
        if (!entry) continue;

        const rawHtml = decodeUtf8(extractEntry(buf, entry));
        const doc = parse(rawHtml);
        const bodyNode = findFirst(doc, 'body') ?? doc;
        const bodyText = nodeText(bodyNode, true).trim();
        if (bodyText.length < 20) continue;

        const hNode = findFirst(bodyNode, 'h1') ?? findFirst(bodyNode, 'h2') ?? findFirst(bodyNode, 'h3') ?? findFirst(doc, 'title');
        const rawTitle = nodeText(hNode, false).replace(/\s+/g, ' ').trim();
        const title = rawTitle && rawTitle.length <= 120 ? rawTitle : `Chapter ${chapters.length + 1}`;

        const paragraphs = bodyText
            .split(/\n+/)
            .map(s => s.trim())
            .filter(Boolean)
            .map(s => `<p>${escapeXml(s)}</p>`)
            .join('');

        chapters.push({
            index: chapters.length + 1,
            href: entryPath,
            title,
            html: `<html xmlns="http://www.w3.org/1999/xhtml"><head></head><body>${paragraphs}</body></html>`,
        });
    }

    return chapters;
}
