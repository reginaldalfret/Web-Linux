#include <string.h>

static int g_hwjs_argc = 0;
static char **g_hwjs_argv = 0;

__attribute__((constructor))
static void __hwjs_capture_args(int argc, char **argv) {
    g_hwjs_argc = argc;
    g_hwjs_argv = argv;
}

unsigned int __cl_get_argc(void) {
    return g_hwjs_argc > 0 ? (unsigned int)g_hwjs_argc : 0u;
}

unsigned int __cl_get_argv_len(unsigned int idx) {
    if (!g_hwjs_argv || (int)idx >= g_hwjs_argc || !g_hwjs_argv[idx]) {
        return 0u;
    }
    return (unsigned int)strlen(g_hwjs_argv[idx]);
}

unsigned int __cl_copy_argv(char *buf, unsigned int idx) {
    if (!buf || !g_hwjs_argv || (int)idx >= g_hwjs_argc || !g_hwjs_argv[idx]) {
        return 0u;
    }
    unsigned int len = (unsigned int)strlen(g_hwjs_argv[idx]);
    memcpy(buf, g_hwjs_argv[idx], (size_t)len + 1u);
    return len;
}
