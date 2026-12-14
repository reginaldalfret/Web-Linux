#include "p350_wayland_proto.h"
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fcntl.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <unistd.h>
#include <vector>

static bool send_msg(int fd, const std::vector<uint8_t> &m) {
    size_t off = 0;
    while (off < m.size()) {
        ssize_t n = write(fd, m.data() + off, m.size() - off);
        if (n <= 0) return false;
        off += static_cast<size_t>(n);
    }
    return true;
}

int main() {
    const char *runtime_dir = std::getenv("XDG_RUNTIME_DIR");
    if (!runtime_dir || !*runtime_dir) runtime_dir = "/tmp";
    std::string sock_path = std::string(runtime_dir) + "/wayland-0";

    int fd = socket(AF_UNIX, SOCK_STREAM, 0);
    struct sockaddr_un addr {};
    addr.sun_family = AF_UNIX;
    std::snprintf(addr.sun_path, sizeof(addr.sun_path), "%s", sock_path.c_str());
    if (fd < 0 || connect(fd, reinterpret_cast<struct sockaddr *>(&addr), sizeof(addr)) != 0) {
        std::fprintf(stderr, "P350_WAYLAND_CLIENT_CONNECT_FAIL\n");
        return 1;
    }

    uint32_t next_id = 2;
    uint32_t reg_id = next_id++;
    {
        std::vector<uint8_t> pl;
        wl::push_u32(pl, reg_id);
        send_msg(fd, wl::build_msg(wl::WL_DISPLAY_ID, wl::WL_DISPLAY_GET_REGISTRY, pl));
    }
    uint32_t sync_id = next_id++;
    {
        std::vector<uint8_t> pl;
        wl::push_u32(pl, sync_id);
        send_msg(fd, wl::build_msg(wl::WL_DISPLAY_ID, wl::WL_DISPLAY_SYNC, pl));
    }

    // Read globals + sync done
    std::vector<uint8_t> rx;
    uint8_t tmp[2048];
    bool synced = false;
    int globals = 0;
    while (!synced) {
        ssize_t n = read(fd, tmp, sizeof(tmp));
        if (n <= 0) break;
        rx.insert(rx.end(), tmp, tmp + n);
        while (rx.size() >= 8) {
            wl::MsgHeader hdr {};
            std::memcpy(&hdr, rx.data(), 8);
            if (hdr.size() < 8 || rx.size() < hdr.size()) break;
            if (hdr.object_id == reg_id && hdr.opcode() == wl::WL_REGISTRY_EVT_GLOBAL) globals++;
            if (hdr.object_id == sync_id && hdr.opcode() == wl::WL_CALLBACK_EVT_DONE) synced = true;
            rx.erase(rx.begin(), rx.begin() + hdr.size());
        }
    }

    auto bind_global = [&](uint32_t name, const char *iface) -> uint32_t {
        uint32_t id = next_id++;
        std::vector<uint8_t> pl;
        wl::push_u32(pl, name);
        wl::push_str(pl, iface);
        wl::push_u32(pl, 1);
        wl::push_u32(pl, id);
        send_msg(fd, wl::build_msg(reg_id, wl::WL_REGISTRY_BIND, pl));
        return id;
    };

    uint32_t comp_id = bind_global(1, "wl_compositor");
    uint32_t shm_id = bind_global(2, "wl_shm");
    uint32_t wm_id = bind_global(3, "xdg_wm_base");

    uint32_t surf_id = next_id++;
    {
        std::vector<uint8_t> pl;
        wl::push_u32(pl, surf_id);
        send_msg(fd, wl::build_msg(comp_id, wl::WL_COMPOSITOR_CREATE_SURFACE, pl));
    }

    // Allocate 320x200 ARGB8888 client window surface in SHM
    const int32_t W = 320, H = 200;
    std::vector<uint32_t> pixels(static_cast<size_t>(W * H), 0xFF1E293Bu);
    for (int y = 0; y < 28; y++)
        for (int x = 0; x < W; x++) pixels[y * W + x] = 0xFF3B82F6u;

    int sfd = open("/tmp/p350_wl_shm.bin", O_CREAT | O_RDWR | O_TRUNC, 0644);
    if (sfd >= 0) {
        write(sfd, pixels.data(), pixels.size() * 4);
        close(sfd);
    }

    uint32_t pool_id = next_id++;
    {
        std::vector<uint8_t> pl;
        wl::push_u32(pl, pool_id);
        wl::push_u32(pl, static_cast<uint32_t>(W * H * 4));
        send_msg(fd, wl::build_msg(shm_id, wl::WL_SHM_CREATE_POOL, pl));
    }
    uint32_t buf_id = next_id++;
    {
        std::vector<uint8_t> pl;
        wl::push_u32(pl, buf_id);
        wl::push_u32(pl, 0);
        wl::push_u32(pl, W);
        wl::push_u32(pl, H);
        wl::push_u32(pl, W * 4);
        wl::push_u32(pl, 0);
        send_msg(fd, wl::build_msg(pool_id, wl::WL_SHM_POOL_CREATE_BUFFER, pl));
    }
    uint32_t xdg_surf_id = next_id++;
    {
        std::vector<uint8_t> pl;
        wl::push_u32(pl, xdg_surf_id);
        wl::push_u32(pl, surf_id);
        send_msg(fd, wl::build_msg(wm_id, wl::XDG_WM_BASE_GET_XDG_SURFACE, pl));
    }
    {
        std::vector<uint8_t> pl;
        wl::push_u32(pl, buf_id);
        wl::push_u32(pl, 0);
        wl::push_u32(pl, 0);
        send_msg(fd, wl::build_msg(surf_id, wl::WL_SURFACE_ATTACH, pl));
    }
    {
        std::vector<uint8_t> pl;
        send_msg(fd, wl::build_msg(surf_id, wl::WL_SURFACE_COMMIT, pl));
    }

    std::printf("P350_WAYLAND_CLIENT_OK globals=%d surface=%u buf=%u\n", globals, surf_id, buf_id);
    close(fd);
    return 0;
}
