#include "p350_wayland_proto.h"
#include <cerrno>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fcntl.h>
#include <linux/fb.h>
#include <sys/epoll.h>
#include <sys/ioctl.h>
#include <sys/mman.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <unistd.h>
#include <unordered_map>

struct ShmPool {
    std::string path;
    int32_t size = 0;
};

struct BufferObj {
    uint32_t pool_id = 0;
    int32_t offset = 0;
    int32_t width = 0;
    int32_t height = 0;
    int32_t stride = 0;
};

struct SurfaceObj {
    uint32_t buffer_id = 0;
    std::string title = "Wayland Client";
    bool committed = false;
};

static bool send_all(int fd, const std::vector<uint8_t> &v) {
    size_t off = 0;
    while (off < v.size()) {
        ssize_t n = write(fd, v.data() + off, v.size() - off);
        if (n <= 0) return false;
        off += static_cast<size_t>(n);
    }
    return true;
}

int main(int argc, char **argv) {
    const char *runtime_dir = std::getenv("XDG_RUNTIME_DIR");
    if (!runtime_dir || !*runtime_dir) runtime_dir = "/tmp";
    std::string sock_path = std::string(runtime_dir) + "/wayland-0";
    unlink(sock_path.c_str());

    int fb = open("/dev/fb0", O_RDWR);
    uint32_t *fb_px = nullptr;
    uint32_t fb_w = 0, fb_h = 0, fb_stride_px = 0, fb_smem = 0;
    struct fb_var_screeninfo vinfo {};
    struct fb_fix_screeninfo finfo {};
    if (fb >= 0) {
        if (ioctl(fb, FBIOGET_VSCREENINFO, &vinfo) == 0 && ioctl(fb, FBIOGET_FSCREENINFO, &finfo) == 0) {
            fb_w = vinfo.xres;
            fb_h = vinfo.yres;
            fb_stride_px = finfo.line_length / 4;
            fb_smem = finfo.smem_len;
            void *m = mmap(nullptr, fb_smem, PROT_READ | PROT_WRITE, MAP_SHARED, fb, 0);
            if (m != MAP_FAILED) fb_px = static_cast<uint32_t *>(m);
        }
    }

    // Paint clean Plasma-inspired desktop backdrop on /dev/fb0
    if (fb_px) {
        for (uint32_t y = 0; y < fb_h; y++) {
            for (uint32_t x = 0; x < fb_w; x++) {
                uint8_t r = static_cast<uint8_t>(12 + (x * 28) / (fb_w ? fb_w : 1));
                uint8_t g = static_cast<uint8_t>(18 + (y * 42) / (fb_h ? fb_h : 1));
                uint8_t b = 52;
                fb_px[y * fb_stride_px + x] = (0xFFu << 24) | (r << 16) | (g << 8) | b;
            }
        }
    }

    int srv = socket(AF_UNIX, SOCK_STREAM, 0);
    struct sockaddr_un addr {};
    addr.sun_family = AF_UNIX;
    std::snprintf(addr.sun_path, sizeof(addr.sun_path), "%s", sock_path.c_str());
    if (srv < 0 || bind(srv, reinterpret_cast<struct sockaddr *>(&addr), sizeof(addr)) != 0 || listen(srv, 4) != 0) {
        std::fprintf(stderr, "P350_WAYLAND_COMPOSITOR_FAIL errno=%d\n", errno);
        return 1;
    }
    std::printf("P350_WAYLAND_COMPOSITOR_READY sock=%s fb=%ux%u\n", sock_path.c_str(), fb_w, fb_h);
    std::fflush(stdout);

    int cli = accept(srv, nullptr, nullptr);
    if (cli < 0) return 1;

    uint32_t registry_id = 0, compositor_id = 0, shm_id = 0, wm_base_id = 0;
    std::unordered_map<uint32_t, ShmPool> pools;
    std::unordered_map<uint32_t, BufferObj> buffers;
    std::unordered_map<uint32_t, SurfaceObj> surfaces;
    uint32_t xdg_surf_to_wl = 0;
    bool composite_done = false;

    std::vector<uint8_t> rx;
    uint8_t tmp[4096];
    while (!composite_done) {
        ssize_t n = read(cli, tmp, sizeof(tmp));
        if (n <= 0) break;
        rx.insert(rx.end(), tmp, tmp + n);

        while (rx.size() >= 8) {
            wl::MsgHeader hdr {};
            std::memcpy(&hdr, rx.data(), 8);
            uint16_t sz = hdr.size();
            if (sz < 8 || rx.size() < sz) break;
            const uint8_t *p = rx.data() + 8;
            size_t plen = sz - 8;

            auto read_u32 = [&](size_t off) -> uint32_t {
                uint32_t v = 0;
                if (off + 4 <= plen) std::memcpy(&v, p + off, 4);
                return v;
            };

            if (hdr.object_id == wl::WL_DISPLAY_ID && hdr.opcode() == wl::WL_DISPLAY_GET_REGISTRY) {
                registry_id = read_u32(0);
                const char *ifaces[] = {"wl_compositor", "wl_shm", "xdg_wm_base", "wl_seat"};
                for (uint32_t g = 1; g <= 4; g++) {
                    std::vector<uint8_t> pl;
                    wl::push_u32(pl, g);
                    wl::push_str(pl, ifaces[g - 1]);
                    wl::push_u32(pl, 1);
                    send_all(cli, wl::build_msg(registry_id, wl::WL_REGISTRY_EVT_GLOBAL, pl));
                }
            } else if (hdr.object_id == wl::WL_DISPLAY_ID && hdr.opcode() == wl::WL_DISPLAY_SYNC) {
                uint32_t cb_id = read_u32(0);
                std::vector<uint8_t> pl;
                wl::push_u32(pl, 1);
                send_all(cli, wl::build_msg(cb_id, wl::WL_CALLBACK_EVT_DONE, pl));
            } else if (hdr.object_id == registry_id && hdr.opcode() == wl::WL_REGISTRY_BIND) {
                uint32_t name = read_u32(0);
                uint32_t slen = read_u32(4);
                size_t padded = (slen + 3u) & ~3u;
                uint32_t new_id = read_u32(8 + padded + 4);
                if (name == 1) compositor_id = new_id;
                else if (name == 2) shm_id = new_id;
                else if (name == 3) wm_base_id = new_id;
            } else if (hdr.object_id == compositor_id && hdr.opcode() == wl::WL_COMPOSITOR_CREATE_SURFACE) {
                uint32_t sid = read_u32(0);
                surfaces[sid] = SurfaceObj{};
            } else if (hdr.object_id == shm_id && hdr.opcode() == wl::WL_SHM_CREATE_POOL) {
                uint32_t pid = read_u32(0);
                int32_t sz_pool = static_cast<int32_t>(read_u32(4));
                pools[pid] = ShmPool{"/tmp/p350_wl_shm.bin", sz_pool};
            } else if (pools.count(hdr.object_id) && hdr.opcode() == wl::WL_SHM_POOL_CREATE_BUFFER) {
                uint32_t bid = read_u32(0);
                BufferObj b;
                b.pool_id = hdr.object_id;
                b.offset = static_cast<int32_t>(read_u32(4));
                b.width = static_cast<int32_t>(read_u32(8));
                b.height = static_cast<int32_t>(read_u32(12));
                b.stride = static_cast<int32_t>(read_u32(16));
                buffers[bid] = b;
            } else if (hdr.object_id == wm_base_id && hdr.opcode() == wl::XDG_WM_BASE_GET_XDG_SURFACE) {
                xdg_surf_to_wl = read_u32(4);
            } else if (surfaces.count(hdr.object_id) && hdr.opcode() == wl::WL_SURFACE_ATTACH) {
                surfaces[hdr.object_id].buffer_id = read_u32(0);
            } else if (surfaces.count(hdr.object_id) && hdr.opcode() == wl::WL_SURFACE_COMMIT) {
                SurfaceObj &s = surfaces[hdr.object_id];
                s.committed = true;
                if (buffers.count(s.buffer_id) && fb_px) {
                    const BufferObj &b = buffers[s.buffer_id];
                    int sfd = open(pools[b.pool_id].path.c_str(), O_RDONLY);
                    if (sfd >= 0) {
                        std::vector<uint32_t> cbuf(static_cast<size_t>(b.width * b.height));
                        if (pread(sfd, cbuf.data(), cbuf.size() * 4, b.offset) > 0) {
                            uint32_t wx = 80, wy = 60;
                            for (int32_t y = 0; y < b.height && (wy + y) < fb_h; y++) {
                                for (int32_t x = 0; x < b.width && (wx + x) < fb_w; x++) {
                                    fb_px[(wy + y) * fb_stride_px + (wx + x)] = cbuf[y * b.width + x];
                                }
                            }
                        }
                        close(sfd);
                    }
                }
                if (fb_px) {
                    vinfo.activate = FB_ACTIVATE_NOW | FB_ACTIVATE_FORCE;
                    ioctl(fb, FBIOPUT_VSCREENINFO, &vinfo);
                    ioctl(fb, FBIOPAN_DISPLAY, &vinfo);
                }
                composite_done = true;
                std::printf("P350_WAYLAND_COMPOSITOR_COMMIT_OK surface=%u buf=%u\n", hdr.object_id, s.buffer_id);
                std::fflush(stdout);
            }

            rx.erase(rx.begin(), rx.begin() + sz);
        }
    }

    if (fb_px) munmap(fb_px, fb_smem);
    if (fb >= 0) close(fb);
    close(cli);
    close(srv);
    unlink(sock_path.c_str());
    return composite_done ? 0 : 1;
}
