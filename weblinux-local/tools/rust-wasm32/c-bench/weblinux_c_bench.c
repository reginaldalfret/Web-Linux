#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

static uint64_t now_us(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (uint64_t)ts.tv_sec * 1000000ULL + (uint64_t)(ts.tv_nsec / 1000ULL);
}

int main(void) {
    uint64_t t0 = now_us();
    volatile uint64_t acc = 1;
    uint64_t local_acc = 1;
    for (uint64_t i = 1; i <= 500000; i++) {
        local_acc = local_acc * 6364136223846793005ULL + i;
    }
    acc = local_acc;
    uint64_t int_us = now_us() - t0;

    t0 = now_us();
    double facc = 1.0;
    for (int i = 1; i <= 200000; i++) {
        facc = facc * 1.000001 + (double)i * 0.000001;
        if (facc > 1e6) facc *= 0.5;
    }
    volatile double fsink = facc;
    uint64_t float_us = now_us() - t0;

    t0 = now_us();
    uint64_t sum = 0;
    for (int k = 0; k < 200; k++) {
        uint8_t *src = (uint8_t *)malloc(4096);
        uint8_t *dst = (uint8_t *)malloc(4096);
        memset(src, k & 0xff, 4096);
        src[0] = (uint8_t)(k & 0x7f);
        memcpy(dst, src, 4096);
        sum += dst[0] + dst[4095];
        free(src);
        free(dst);
    }
    volatile uint64_t asink = sum;
    uint64_t alloc_us = now_us() - t0;

    t0 = now_us();
    const char *p = "/tmp/p347_c_fs_bench.bin";
    uint8_t *buf = (uint8_t *)malloc(65536);
    memset(buf, 0x5A, 65536);
    FILE *fw = fopen(p, "wb");
    if (fw) { fwrite(buf, 1, 65536, fw); fclose(fw); }
    size_t rlen = 0;
    FILE *fr = fopen(p, "rb");
    if (fr) { rlen = fread(buf, 1, 65536, fr); fclose(fr); }
    remove(p);
    free(buf);
    uint64_t fs_us = now_us() - t0;

    printf("C_BENCH_OK int_us=%llu float_us=%llu alloc_us=%llu fs_us=%llu chk=%llu/%.2f/%llu/%zu\n",
        (unsigned long long)int_us,
        (unsigned long long)float_us,
        (unsigned long long)alloc_us,
        (unsigned long long)fs_us,
        (unsigned long long)(acc & 0xffffULL),
        (double)fsink,
        (unsigned long long)asink,
        rlen);
    return 0;
}
