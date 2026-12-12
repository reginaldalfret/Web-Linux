#include <stdint.h>
#include <stdio.h>

extern int weblinux_rust_mul(int a, int b);
extern uint32_t weblinux_rust_checksum(const uint8_t *ptr, size_t len);

int main(void) {
    int prod = weblinux_rust_mul(6, 7);
    const char *msg = "weblinux";
    uint32_t chk = weblinux_rust_checksum((const uint8_t *)msg, 8);
    printf("C_CALLS_RUST_FFI_OK mul=%d checksum=0x%08x\n", prod, chk);
    return prod == 42 ? 0 : 1;
}
