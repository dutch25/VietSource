#ifndef EDGE_TTS_GEC_H
#define EDGE_TTS_GEC_H

#include <stdint.h>
#include <stddef.h>
#include <string.h>
#include <stdio.h>
#include <math.h>

static const uint32_t VS_SHA256_INIT[8] = {
    0x6A09E667u, 0xBB67AE85u, 0x3C6EF372u, 0xA54FF53Au,
    0x510E527Fu, 0x9B05688Cu, 0x1F83D9ABu, 0x5BE0CD19u
};
static const uint32_t VS_SHA256_STATE[8] = {
    0xFD9FBEA2u, 0x91243CE7u, 0xBE499094u, 0xCD2E1E0Au,
    0x6C006F49u, 0x04BD35ABu, 0xFEB0A7E4u, 0x03EFFBD2u
};
static const uint32_t VS_SHA256_SCHED[14] = {
    0xEB24BF9Eu, 0x1558691Fu, 0xA0C09EE2u, 0x0CFA32BAu,
    0xA622EE8Cu, 0xD1DD9491u, 0xC0DD25A0u, 0xF9E70AB6u,
    0xF0C31573u, 0x7058CE4Eu, 0x7188E606u, 0x00E5AB33u,
    0xD258B060u, 0x72766564u
};
static const uint32_t VS_SHA256_K[64] = {
    0x428A2F98u, 0x71374491u, 0xB5C0FBCFu, 0xE9B5DBA5u, 0x3956C25Bu, 0x59F111F1u, 0x923F82A4u, 0xAB1C5ED5u,
    0xD807AA98u, 0x12835B01u, 0x243185BEu, 0x550C7DC3u, 0x72BE5D74u, 0x80DEB1FEu, 0x9BDC06A7u, 0xC19BF174u,
    0xE49B69C1u, 0xEFBE4786u, 0x0FC19DC6u, 0x240CA1CCu, 0x2DE92C6Fu, 0x4A7484AAu, 0x5CB0A9DCu, 0x76F988DAu,
    0x983E5152u, 0xA831C66Du, 0xB00327C8u, 0xBF597FC7u, 0xC6E00BF3u, 0xD5A79147u, 0x06CA6351u, 0x14292967u,
    0x27B70A85u, 0x2E1B2138u, 0x4D2C6DFCu, 0x53380D13u, 0x650A7354u, 0x766A0ABBu, 0x81C2C92Eu, 0x92722C85u,
    0xA2BFE8A1u, 0xA81A664Bu, 0xC24B8B70u, 0xC76C51A3u, 0xD192E819u, 0xD6990624u, 0xF40E3585u, 0x106AA070u,
    0x19A4C116u, 0x1E376C08u, 0x2748774Cu, 0x34B0BCB5u, 0x391C0CB3u, 0x4ED8AA4Au, 0x5B9CCA4Fu, 0x682E6FF3u,
    0x748F82EEu, 0x78A5636Fu, 0x84C87814u, 0x8CC70208u, 0x90BEFFFAu, 0xA4506CEBu, 0xBEF9A3F7u, 0xC67178F2u
};

static const uint32_t VS_CS64_COEFF[14][2] = {
    {0xE82E91B1u, 0xB32700D0u}, {0x44DE24C6u, 0x88DFF51Du}, {0x3BEB65BCu, 0x29514038u},
    {0xC89C5933u, 0xB328CBDFu}, {0x8D1EC211u, 0xD405B4D5u}, {0x314EF5D5u, 0x26E55F3Cu},
    {0xE92491B1u, 0x607801C6u}, {0xF0A5B9D5u, 0x82B2C1FBu}, {0x06064CF3u, 0xFA51A3DAu},
    {0xDA79FA60u, 0x207CC464u}, {0xBED20560u, 0x3C3C74F3u}, {0x89F9C9F8u, 0xD2D14B61u},
    {0x35FA38C6u, 0xBB04A2C1u}, {0xCB49E3C6u, 0xC5626167u}
};

static inline uint32_t vs_rotr32(uint32_t x, int n) { return (x >> n) | (x << (32 - n)); }
static inline uint32_t vs_rol16(uint32_t x) { return (x << 16) | (x >> 16); }
static inline uint32_t vs_sig0(uint32_t x) { return vs_rotr32(x, 7) ^ vs_rotr32(x, 18) ^ (x >> 3); }
static inline uint32_t vs_sig1(uint32_t x) { return vs_rotr32(x, 17) ^ vs_rotr32(x, 19) ^ (x >> 10); }

static void vs_sha256_rounds(uint32_t st[8], const uint32_t w[64], int first_round, int use_block_k) {
    uint32_t a=st[0], b=st[1], c=st[2], d=st[3], e=st[4], f=st[5], g=st[6], h=st[7];
    for (int i = first_round; i < 64; i++) {
        uint32_t k = (use_block_k && i == 14) ? 0xC9DC06A7u : VS_SHA256_K[i];
        uint32_t S1 = vs_rotr32(e, 6) ^ vs_rotr32(e, 11) ^ vs_rotr32(e, 25);
        uint32_t ch = (e & f) ^ ((~e) & g);
        uint32_t temp1 = h + S1 + ch + k + w[i];
        uint32_t S0 = vs_rotr32(a, 2) ^ vs_rotr32(a, 13) ^ vs_rotr32(a, 22);
        uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
        uint32_t temp2 = S0 + maj;
        h = g; g = f; f = e; e = d + temp1; d = c; c = b; b = a; a = temp1 + temp2;
    }
    st[0]=a; st[1]=b; st[2]=c; st[3]=d; st[4]=e; st[5]=f; st[6]=g; st[7]=h;
}

static void vs_sha256_expand(uint32_t w[64], int first_word) {
    for (int i = first_word; i < 64; i++) {
        w[i] = vs_sig1(w[i - 2]) + w[i - 7] + vs_sig0(w[i - 15]) + w[i - 16];
    }
}

static void vs_edge_gec_v2(double unix_ts, char out_hex[82]) {
    double t = unix_ts + 11644473600.0;
    t -= fmod(t, 300.0);
    uint64_t ticks = (uint64_t)llround(t * 10000000.0);
    char str[128];
    int len = snprintf(str, sizeof(str), "%llu6A5AA1D4EAFF4E9FB37E23D68491D6F4", (unsigned long long)ticks);
    const uint8_t *data = (const uint8_t *)str;

    // 1. Initial state from first 7 bytes
    uint32_t w0[64];
    memset(w0, 0, sizeof(w0));
    w0[14] = ((uint32_t)data[0] << 16) | ((uint32_t)data[1] << 8) | (uint32_t)data[2];
    w0[15] = ((uint32_t)data[3] << 24) | ((uint32_t)data[4] << 16) | ((uint32_t)data[5] << 8) | (uint32_t)data[6];
    for (int i = 16; i < 30; i++) {
        uint32_t v = VS_SHA256_SCHED[i - 16];
        if (i - 2 >= 14) v += (i == 16) ? (vs_sig1(w0[14]) ^ 0x000B92C0u) : vs_sig1(w0[i - 2]);
        if (i - 7 >= 14) v += w0[i - 7];
        if (i - 15 >= 14) v += (i == 29) ? (vs_sig0(w0[14]) ^ 0x059C0B80u) : vs_sig0(w0[i - 15]);
        w0[i] = v;
    }
    w0[30] = vs_sig1(w0[28]) + w0[23] + vs_sig0(w0[15]) + w0[14] + 0xC9DC06A7u - VS_SHA256_K[14];
    vs_sha256_expand(w0, 31);
    uint32_t state[8];
    memcpy(state, VS_SHA256_STATE, sizeof(state));
    vs_sha256_rounds(state, w0, 14, 1);
    for (int i = 0; i < 8; i++) state[i] += VS_SHA256_INIT[i];

    // 2. Digest remaining bytes
    uint8_t padded[128];
    memset(padded, 0, sizeof(padded));
    int rem = len - 7;
    memcpy(padded, data + 7, (size_t)rem);
    padded[rem] = 0x80;
    int total_len = 57 + len;
    int pad_blocks = ((rem + 1 + 8) <= 64) ? 64 : 128;
    uint64_t bitlen = (uint64_t)total_len * 8ULL;
    for (int i = 0; i < 8; i++) padded[pad_blocks - 1 - i] = (uint8_t)((bitlen >> (i * 8)) & 0xFF);

    for (int off = 0; off < pad_blocks; off += 64) {
        uint32_t wb[64];
        for (int i = 0; i < 16; i++) {
            int p = off + i * 4;
            wb[i] = ((uint32_t)padded[p] << 24) | ((uint32_t)padded[p+1] << 16) | ((uint32_t)padded[p+2] << 8) | padded[p+3];
        }
        vs_sha256_expand(wb, 16);
        uint32_t work[8];
        memcpy(work, state, sizeof(work));
        vs_sha256_rounds(work, wb, 0, 0);
        for (int i = 0; i < 8; i++) state[i] += work[i];
    }

    uint8_t digest[32];
    for (int i = 0; i < 8; i++) {
        digest[i*4]   = (uint8_t)(state[i] >> 24);
        digest[i*4+1] = (uint8_t)(state[i] >> 16);
        digest[i*4+2] = (uint8_t)(state[i] >> 8);
        digest[i*4+3] = (uint8_t)(state[i]);
    }

    // 3. CS64 digest
    uint32_t key_a = ((uint32_t)digest[0] | ((uint32_t)digest[1]<<8) | ((uint32_t)digest[2]<<16) | ((uint32_t)digest[3]<<24)) | 1u;
    uint32_t key_b = ((uint32_t)digest[4] | ((uint32_t)digest[5]<<8) | ((uint32_t)digest[6]<<16) | ((uint32_t)digest[7]<<24)) | 1u;
    uint32_t fa = key_a * 0x82893933u;
    uint32_t fb = key_b * 0x82893933u;

    uint32_t terms[64], offsets[64];
    int n = 0;
    for (int i = 0; i < 14; i++) {
        terms[n] = VS_CS64_COEFF[i][0] * ((i % 2 == 0) ? fa : fb);
        offsets[n] = VS_CS64_COEFF[i][1];
        n++;
    }

    uint8_t cdata[136];
    memset(cdata, 0, sizeof(cdata));
    cdata[0] = 0;
    memcpy(cdata + 1, data, (size_t)len);
    int clen = 1 + len;
    int nw = (clen + 3) / 4;
    if (nw % 2) nw++;
    for (int i = 0; i < nw; i++) {
        uint32_t word = (uint32_t)cdata[i*4] | ((uint32_t)cdata[i*4+1]<<8) | ((uint32_t)cdata[i*4+2]<<16) | ((uint32_t)cdata[i*4+3]<<24);
        uint32_t term = word * ((i % 2 == 0) ? key_a : key_b);
        uint32_t off = vs_rol16(word) * ((i % 2 == 0) ? 0xEF0569FBu : 0xC31713DBu);
        if (i == 0) {
            term += 0xF2F90B1Au * fa;
            off += 0x0B1A0000u;
        }
        terms[n] = term;
        offsets[n] = off;
        n++;
    }

    uint32_t swap_acc = 0, swap_last = 0, cs_state = 0, acc = 0;
    for (int i = 0; i < n; i += 2) {
        uint32_t x = terms[i], y = terms[i+1];
        uint32_t tt = vs_rol16(offsets[i] + x);
        uint32_t q = tt * 0x76F50F34u;
        swap_acc += vs_rol16(q) * 0xC3EFEA97u + q;

        tt = vs_rol16(offsets[i+1] + y);
        q = tt * 0x1881CE3Cu;
        swap_last = vs_rol16(q) * 0x35BD1EC9u + q;
        swap_acc += swap_last;

        cs_state = cs_state * key_a + x;
        cs_state = vs_rol16(cs_state) * 0xCF98B111u;
        cs_state = vs_rol16(cs_state) * 0x87085B9Fu;
        cs_state = vs_rol16(cs_state) * 0x12CEB96Du;
        cs_state = vs_rol16(cs_state) * 0x257E1D83u;
        acc += cs_state;

        tt = cs_state * key_b + y;
        tt = vs_rol16(tt) * 0xA27416F5u;
        tt = vs_rol16(tt) * 0xD38396FFu;
        cs_state = vs_rol16(vs_rol16(tt) * 0x7C932B89u) * 0xBFA49F69u;
        acc += cs_state;
    }

    uint32_t c0 = swap_last ^ cs_state;
    uint32_t c1 = swap_acc ^ acc;
    uint8_t csb[8] = {
        (uint8_t)c0, (uint8_t)(c0>>8), (uint8_t)(c0>>16), (uint8_t)(c0>>24),
        (uint8_t)c1, (uint8_t)(c1>>8), (uint8_t)(c1>>16), (uint8_t)(c1>>24)
    };
    int pos = 0;
    for (int i = 0; i < 8; i++) pos += snprintf(out_hex + pos, 3, "%02X", csb[i]);
    out_hex[pos++] = '-';
    for (int i = 0; i < 32; i++) pos += snprintf(out_hex + pos, 3, "%02X", digest[i]);
    out_hex[pos] = '\0';
}

#endif
