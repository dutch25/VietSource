#ifndef SHERPA_TAR_HELPER_H
#define SHERPA_TAR_HELPER_H

#import <Foundation/Foundation.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <bzlib.h>
#include <sys/stat.h>

static inline unsigned long long vs_parse_octal(const char *p, size_t n) {
    unsigned long long v = 0;
    for (size_t i = 0; i < n && p[i]; i++) {
        if (p[i] >= '0' && p[i] <= '7') v = (v << 3) | (unsigned long long)(p[i] - '0');
    }
    return v;
}

static inline BOOL vs_extract_tar_bz2(NSString *bz2Path, NSString *destDir) {
    FILE *fp = fopen([bz2Path fileSystemRepresentation], "rb");
    if (!fp) return NO;
    int bzerr = BZ_OK;
    BZFILE *bz = BZ2_bzReadOpen(&bzerr, fp, 0, 0, NULL, 0);
    if (!bz || bzerr != BZ_OK) { fclose(fp); return NO; }

    NSFileManager *fm = [NSFileManager defaultManager];
    [fm createDirectoryAtPath:destDir withIntermediateDirectories:YES attributes:nil error:nil];

    uint8_t hdr[512];
    BOOL ok = YES;
    while (1) {
        int n = BZ2_bzRead(&bzerr, bz, hdr, 512);
        if (n == 0 && bzerr == BZ_STREAM_END) break;
        if (n != 512 || (bzerr != BZ_OK && bzerr != BZ_STREAM_END)) { ok = NO; break; }

        BOOL allZero = YES;
        for (int i = 0; i < 512; i++) { if (hdr[i] != 0) { allZero = NO; break; } }
        if (allZero) break;

        char nameBuf[256];
        memset(nameBuf, 0, sizeof(nameBuf));
        if (hdr[345] != 0) {
            snprintf(nameBuf, sizeof(nameBuf), "%.155s/%.100s", (const char *)(hdr + 345), (const char *)hdr);
        } else {
            snprintf(nameBuf, sizeof(nameBuf), "%.100s", (const char *)hdr);
        }
        NSString *rel = [NSString stringWithUTF8String:nameBuf];
        if (!rel || [rel containsString:@".."]) { ok = NO; break; }

        char typeflag = (char)hdr[156];
        unsigned long long fileSize = vs_parse_octal((const char *)(hdr + 124), 12);
        NSString *fullPath = [destDir stringByAppendingPathComponent:rel];

        if (typeflag == '5') {
            [fm createDirectoryAtPath:fullPath withIntermediateDirectories:YES attributes:nil error:nil];
        } else if (typeflag == '0' || typeflag == '\0') {
            [fm createDirectoryAtPath:[fullPath stringByDeletingLastPathComponent] withIntermediateDirectories:YES attributes:nil error:nil];
            FILE *out = fopen([fullPath fileSystemRepresentation], "wb");
            unsigned long long rem = fileSize;
            uint8_t buf[8192];
            while (rem > 0) {
                int chunk = (int)(rem > sizeof(buf) ? sizeof(buf) : rem);
                int r = BZ2_bzRead(&bzerr, bz, buf, chunk);
                if (r <= 0) { ok = NO; break; }
                if (out) fwrite(buf, 1, (size_t)r, out);
                rem -= (unsigned long long)r;
            }
            if (out) fclose(out);
            unsigned long long pad = (512 - (fileSize % 512)) % 512;
            if (pad > 0 && ok) {
                uint8_t padBuf[512];
                BZ2_bzRead(&bzerr, bz, padBuf, (int)pad);
            }
        } else {
            unsigned long long total = ((fileSize + 511) / 512) * 512;
            uint8_t skipBuf[512];
            while (total > 0) {
                int r = BZ2_bzRead(&bzerr, bz, skipBuf, 512);
                if (r <= 0) break;
                total -= (unsigned long long)r;
            }
        }
        if (!ok || bzerr == BZ_STREAM_END) break;
    }

    BZ2_bzReadClose(&bzerr, bz);
    fclose(fp);
    return ok;
}

static inline NSData *vs_pcm_float_to_wav(const float *samples, int32_t n, int32_t sampleRate) {
    if (!samples || n <= 0 || sampleRate <= 0) return nil;
    uint32_t dataSize = (uint32_t)n * 2;
    NSMutableData *wav = [NSMutableData dataWithCapacity:(44 + dataSize)];
    uint32_t chunkSize = 36 + dataSize;
    uint16_t audioFmt = 1, numCh = 1, bits = 16;
    uint32_t sr = (uint32_t)sampleRate;
    uint32_t byteRate = sr * 2;
    uint16_t blockAlign = 2;
    uint32_t sub1 = 16;

    [wav appendBytes:"RIFF" length:4]; [wav appendBytes:&chunkSize length:4];
    [wav appendBytes:"WAVEfmt " length:8]; [wav appendBytes:&sub1 length:4];
    [wav appendBytes:&audioFmt length:2]; [wav appendBytes:&numCh length:2];
    [wav appendBytes:&sr length:4]; [wav appendBytes:&byteRate length:4];
    [wav appendBytes:&blockAlign length:2]; [wav appendBytes:&bits length:2];
    [wav appendBytes:"data" length:4]; [wav appendBytes:&dataSize length:4];

    for (int32_t i = 0; i < n; i++) {
        float s = samples[i];
        if (s > 1.0f) s = 1.0f;
        else if (s < -1.0f) s = -1.0f;
        int16_t pcm = (int16_t)(s * 32767.0f);
        [wav appendBytes:&pcm length:2];
    }
    return wav;
}

#endif
