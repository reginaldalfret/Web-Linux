#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <linux/fb.h>
#include <pthread.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/epoll.h>
#include <sys/eventfd.h>
#include <sys/ioctl.h>
#include <sys/mman.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>
#include <sys/wait.h>
#include <unistd.h>

static void *thread_fn(void *arg) {
    int *val = (int *)arg;
    *val = 42;
    return NULL;
}

int main(void) {
    printf("P350_ABI_PROBE_START sizeof_ptr=%zu\n", sizeof(void *));

    /* 1. fork + waitpid */
    pid_t pid = fork();
    if (pid == 0) {
        _exit(7);
    } else if (pid > 0) {
        int status = 0;
        waitpid(pid, &status, 0);
        printf("PROBE fork_waitpid=%s exit=%d\n",
               WIFEXITED(status) && WEXITSTATUS(status) == 7 ? "PASS" : "FAIL",
               WIFEXITED(status) ? WEXITSTATUS(status) : -1);
    } else {
        printf("PROBE fork_waitpid=FAIL errno=%d (%s)\n", errno, strerror(errno));
    }

    /* 2. socketpair(AF_UNIX) */
    int sv[2] = {-1, -1};
    if (socketpair(AF_UNIX, SOCK_STREAM, 0, sv) == 0) {
        const char *msg = "WAYLAND_IPC_OK";
        write(sv[0], msg, strlen(msg));
        char buf[32] = {0};
        read(sv[1], buf, sizeof(buf) - 1);
        printf("PROBE socketpair_unix=%s msg=%s\n", strcmp(buf, msg) == 0 ? "PASS" : "FAIL", buf);
        close(sv[0]);
        close(sv[1]);
    } else {
        printf("PROBE socketpair_unix=FAIL errno=%d (%s)\n", errno, strerror(errno));
    }

    /* 3. AF_UNIX filesystem socket bind/listen/connect */
    const char *sock_path = "/tmp/p350_wayland_test.sock";
    unlink(sock_path);
    int srv = socket(AF_UNIX, SOCK_STREAM, 0);
    struct sockaddr_un addr;
    memset(&addr, 0, sizeof(addr));
    addr.sun_family = AF_UNIX;
    strncpy(addr.sun_path, sock_path, sizeof(addr.sun_path) - 1);
    if (srv >= 0 && bind(srv, (struct sockaddr *)&addr, sizeof(addr)) == 0 && listen(srv, 4) == 0) {
        int cli = socket(AF_UNIX, SOCK_STREAM, 0);
        int cr = (cli >= 0) ? connect(cli, (struct sockaddr *)&addr, sizeof(addr)) : -1;
        int acc = (cr == 0) ? accept(srv, NULL, NULL) : -1;
        printf("PROBE af_unix_bind_accept=%s\n", (acc >= 0) ? "PASS" : "FAIL");
        if (acc >= 0) close(acc);
        if (cli >= 0) close(cli);
    } else {
        printf("PROBE af_unix_bind_accept=FAIL errno=%d (%s)\n", errno, strerror(errno));
    }
    if (srv >= 0) close(srv);
    unlink(sock_path);

    /* 4. epoll + eventfd */
    int ep = epoll_create1(0);
    int efd = eventfd(1, EFD_NONBLOCK);
    if (ep >= 0 && efd >= 0) {
        struct epoll_event ev = {.events = EPOLLIN, .data.fd = efd};
        epoll_ctl(ep, EPOLL_CTL_ADD, efd, &ev);
        struct epoll_event out;
        int n = epoll_wait(ep, &out, 1, 100);
        printf("PROBE epoll_eventfd=%s n=%d\n", n == 1 ? "PASS" : "FAIL", n);
    } else {
        printf("PROBE epoll_eventfd=FAIL errno=%d\n", errno);
    }
    if (ep >= 0) close(ep);
    if (efd >= 0) close(efd);

    /* 5. mmap(MAP_SHARED | MAP_ANONYMOUS) */
    void *shm = mmap(NULL, 4096, PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0);
    if (shm != MAP_FAILED) {
        *(volatile int *)shm = 0x12345678;
        printf("PROBE mmap_shared=PASS val=0x%x\n", *(volatile int *)shm);
        munmap(shm, 4096);
    } else {
        printf("PROBE mmap_shared=FAIL errno=%d\n", errno);
    }

    /* 6. pthread_create + join */
    pthread_t th;
    int tval = 0;
    if (pthread_create(&th, NULL, thread_fn, &tval) == 0) {
        pthread_join(th, NULL);
        printf("PROBE pthread=%s val=%d\n", tval == 42 ? "PASS" : "FAIL", tval);
    } else {
        printf("PROBE pthread=FAIL errno=%d (%s)\n", errno, strerror(errno));
    }

    /* 7. /dev/fb0 framebuffer + draw gradient */
    int fb = open("/dev/fb0", O_RDWR);
    if (fb >= 0) {
        struct fb_var_screeninfo vinfo;
        struct fb_fix_screeninfo finfo;
        if (ioctl(fb, FBIOGET_VSCREENINFO, &vinfo) == 0 && ioctl(fb, FBIOGET_FSCREENINFO, &finfo) == 0) {
            printf("PROBE fb0=PASS res=%ux%u bpp=%u smem_len=%u\n",
                   vinfo.xres, vinfo.yres, vinfo.bits_per_pixel, finfo.smem_len);
            if (finfo.smem_len > 0) {
                uint32_t *px = mmap(NULL, finfo.smem_len, PROT_READ | PROT_WRITE, MAP_SHARED, fb, 0);
                if (px != MAP_FAILED) {
                    uint32_t w = vinfo.xres, h = vinfo.yres;
                    for (uint32_t y = 0; y < h; y++) {
                        for (uint32_t x = 0; x < w; x++) {
                            uint8_t r = (uint8_t)((x * 255) / (w ? w : 1));
                            uint8_t g = (uint8_t)((y * 255) / (h ? h : 1));
                            uint8_t b = 180;
                            px[y * (finfo.line_length / 4) + x] = (0xFFU << 24) | (r << 16) | (g << 8) | b;
                        }
                    }
                    munmap(px, finfo.smem_len);
                    printf("PROBE fb0_mmap_draw=PASS\n");
                } else {
                    printf("PROBE fb0_mmap_draw=FAIL errno=%d (%s)\n", errno, strerror(errno));
                }
            }
        } else {
            printf("PROBE fb0=FAIL ioctl errno=%d\n", errno);
        }
        close(fb);
    } else {
        printf("PROBE fb0=FAIL open errno=%d (%s)\n", errno, strerror(errno));
    }

    /* 8. /dev/dri/card0 & /dev/input/event0 */
    int dri = open("/dev/dri/card0", O_RDWR);
    printf("PROBE dri_card0=%s errno=%d\n", dri >= 0 ? "PASS" : "FAIL", dri >= 0 ? 0 : errno);
    if (dri >= 0) close(dri);

    int inp = open("/dev/input/event0", O_RDONLY | O_NONBLOCK);
    printf("PROBE input_event0=%s errno=%d\n", inp >= 0 ? "PASS" : "FAIL", inp >= 0 ? 0 : errno);
    if (inp >= 0) close(inp);

    printf("P350_ABI_PROBE_DONE\n");
    return 0;
}
