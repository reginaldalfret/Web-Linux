#pragma once
#include <cstdint>
#include <cstring>
#include <vector>

namespace wl {
// Standard Wayland object IDs & opcodes
constexpr uint32_t WL_DISPLAY_ID = 1;
constexpr uint16_t WL_DISPLAY_SYNC = 0;
constexpr uint16_t WL_DISPLAY_GET_REGISTRY = 1;
constexpr uint16_t WL_DISPLAY_EVT_ERROR = 0;
constexpr uint16_t WL_DISPLAY_EVT_DELETE_ID = 1;

constexpr uint16_t WL_CALLBACK_EVT_DONE = 0;

constexpr uint16_t WL_REGISTRY_BIND = 0;
constexpr uint16_t WL_REGISTRY_EVT_GLOBAL = 0;

constexpr uint16_t WL_COMPOSITOR_CREATE_SURFACE = 0;
constexpr uint16_t WL_SHM_CREATE_POOL = 0;
constexpr uint16_t WL_SHM_POOL_CREATE_BUFFER = 0;
constexpr uint16_t WL_SURFACE_ATTACH = 1;
constexpr uint16_t WL_SURFACE_DAMAGE = 2;
constexpr uint16_t WL_SURFACE_COMMIT = 6;

constexpr uint16_t XDG_WM_BASE_GET_XDG_SURFACE = 2;
constexpr uint16_t XDG_SURFACE_GET_TOPLEVEL = 1;
constexpr uint16_t XDG_TOPLEVEL_SET_TITLE = 2;

struct MsgHeader {
    uint32_t object_id;
    uint32_t size_and_opcode;
    uint16_t opcode() const { return static_cast<uint16_t>(size_and_opcode & 0xFFFFu); }
    uint16_t size() const { return static_cast<uint16_t>(size_and_opcode >> 16); }
};

inline void push_u32(std::vector<uint8_t> &buf, uint32_t v) {
    size_t off = buf.size();
    buf.resize(off + 4);
    std::memcpy(buf.data() + off, &v, 4);
}

inline void push_str(std::vector<uint8_t> &buf, const char *s) {
    uint32_t len = static_cast<uint32_t>(std::strlen(s) + 1);
    push_u32(buf, len);
    size_t padded = (len + 3u) & ~3u;
    size_t off = buf.size();
    buf.resize(off + padded, 0);
    std::memcpy(buf.data() + off, s, len);
}

inline std::vector<uint8_t> build_msg(uint32_t obj_id, uint16_t opcode, const std::vector<uint8_t> &payload) {
    uint32_t total = static_cast<uint32_t>(8 + payload.size());
    std::vector<uint8_t> out(total);
    uint32_t word1 = (total << 16) | static_cast<uint32_t>(opcode);
    std::memcpy(out.data(), &obj_id, 4);
    std::memcpy(out.data() + 4, &word1, 4);
    if (!payload.empty()) std::memcpy(out.data() + 8, payload.data(), payload.size());
    return out;
}
} // namespace wl
