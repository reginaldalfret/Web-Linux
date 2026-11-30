# WebLinux Local

> **"Your Linux. Your Browser. No Installation."**

A client-side operating system platform that boots six full **RISC-V 64-bit (`riscv64`) Linux + KDE Plasma** desktops directly inside a modern web browser — 100% locally via **WebAssembly**, **WebGL2 / VirGL (`vrend-webgl2`)**, and the **Origin Private File System (OPFS)** — with no cloud VMs, accounts, or hypervisors required.

---

## 1. Supported Linux Distributions (Six KDE Plasma Profiles)

All six distributions launch directly into their KDE Plasma desktop from the distribution selector (no intermediate desktop-selector step), each with its own branded wallpaper, KDE accent identity, package manager, and persisted `/root` home disk in OPFS:

| Distribution | Profile ID | Release | Package Manager | Desktop Stack | Graphics Acceleration |
|---|---|---|---|---|---|
| **Debian Linux** | `debian-firefox` | Debian 13 (Trixie) | `apt` | KDE Plasma 6.3 / Qt 6.8 | `wlserver` WebGL2 + `virpipe` wrapper (`systemsettings`) |
| **Ubuntu Linux** | `ubuntu-kde-epiphany` | Ubuntu 24.04.5 LTS | `apt` | KDE Plasma 5.27 / Qt 5.15.13 | `GALLIUM_DRIVER=virpipe` + `vrend-webgl2` (full Qt 5 QSG) |
| **Arch Linux** | `arch-kde` | Rolling (`2026-08-27 + pacman -Syu`) | `pacman` | KDE Plasma 6.8.3 / Qt 6.12 | `wlserver` WebGL2 + `Mesa virgl` (`systemsettings` QRhi OpenGL) |
| **openSUSE Tumbleweed** | `opensuse-tumbleweed-kde` | Snapshot `20261106` | `zypper` | KDE Plasma 6.8.2 / Qt 6.12 | `wlserver` WebGL2 + `virpipe` wrapper (`systemsettings`) |
| **Fedora Linux** | `fedora-kde` | Fedora 45 (`20261022.0`) | `dnf` | KDE Plasma 6 / Qt 6.11+ | `wlserver` WebGL2 + `Mesa virgl` (`systemsettings` QRhi OpenGL) |
| **Alpine Linux** | `alpine-kde` | Alpine 3.24.4 (`musl`) | `apk` | KDE Plasma 6.6.6 / Qt 6.11.1 | `wlserver` WebGL2 (`konsole` & `dolphin` over `wl_shm`) |

> **Core KDE Applications:** Konsole, Dolphin, Kate, and System Settings are supported across the KDE profiles; standalone graphical browsers inside the guest were removed in favor of host-side networking and lightweight desktop workflows.

---

## 2. Architecture & Performance Highlights

- **64-bit NOMMU Linux Kernel (`wasm64_nommu`):** Linux 6.6.0 kernel compiled to 64-bit WebAssembly (based on `linux-wasm`) with multi-worker SMP task scheduling (`maxcpus=4`, `mem=2048M` default) over a single `SharedArrayBuffer` using `Atomics.wait`/`Atomics.notify`.
- **RISC-V 64 Dynamic Translator (`/bin/rv`) + Persistent OPFS JIT Cache:** Executes unmodified `riscv64` ELF binaries via `/bin/rv` (590,014 bytes), translating hot regions into WebAssembly modules and persisting translated code in OPFS (`jitcache.js` + `rv.sha256`) across visits.
- **RVGPU / VirGL Graphics Pipeline (`gpuserver` + `gpu-exec.js` + `vrend-webgl2`):**
  - Guest Mesa `virpipe` communicates over `$XDG_RUNTIME_DIR/rvgpu-0` with `gpuserver`, which streams VirGL commands over a 4 MiB shared-memory ring to `gpu-exec.js` running `vrend.wasm` on a WebGL2 `OffscreenCanvas` worker (`powerPreference: "high-performance"`).
  - Optimized with heartbeat refreshes inside `Executor.turn()`'s ring-drain loop, idle fence gating, shadowed GL framebuffer/scissor state in `blitToCanvas()`, adaptive `watchTable()` polling, and `texSubImage2D` texture reuse.
- **Wayland Window Compositor (`wlserver` + `display.js`):** Bridges guest Wayland surfaces (`wl_shm` and GPU textures) to a WebGL2 canvas with cached `DataView`/`Int32Array` views, zero-allocation empty-slot fast skipping, cached DOM layout bounds, and a `ResizeObserver`-fitted viewport so the KDE taskbar stays visible in both windowed and fullscreen modes.
- **macOS-Styled Desktop Control Bar (`Desktop.tsx`):** Frosted translucent glass menu bar (`bg-[#1c1c1e]/80 backdrop-blur-xl`) with macOS traffic-light dots, distribution SVG logo & short name, live `Uptime` badge, collapsible `Shell` TTY console drawer, `Fullscreen` toggle, and `Power Off` (with OPFS sync).
- **Persistent Chunked Ext4 Storage (`OpfsManager` + `disk-worker.js`):** 1 MiB chunked ext4 root and home (`/root`) images fetched on demand, cached in OPFS with reusable I/O scratch buffers and host-RAM-aware mirror limits, and exportable/restorable via `.wlbk` v2.0 backups.
- **Guest Network Relay (`scripts/guest-net-relay.js`):** Local WebSocket relay (`ws://127.0.0.1:8081`) providing guest IP/DNS networking (`10.0.5.2` / `1.1.1.1`) with RFC1918 private-network blocking.

---

## 3. Repository Layout

```text
weblinux-local/
├── apps/
│   └── web/                          # React 19 + Vite 6 + TypeScript + Tailwind CSS v4 frontend
│       ├── src/
│       │   ├── pages/                # Landing, Compatibility, BootScreen, Desktop, StorageManagement, BackupRestore, Documentation
│       │   ├── components/           # Navbar, Footer
│       │   └── styles/               # Tailwind & theme styles
│       └── public/
│           ├── branding/             # Distro SVG logos (Debian red swirl, Ubuntu, Arch, openSUSE, Fedora, Alpine)
│           ├── manifests/            # Six distribution JSON manifests
│           ├── vrend/                # vrend.js & vrend.wasm VirGL-to-WebGL2 executor
│           ├── display.js            # WebGL2 Wayland compositor & panel/chrome renderer
│           ├── gpu-exec.js           # VrendExecutor & GPU worker bridge
│           ├── linux.js              # Wasm64 kernel/worker orchestrator
│           ├── linux-worker.js       # Per-task Web Worker & /bin/rv JIT loader
│           ├── disk-worker.js        # OPFS chunked block device worker
│           ├── jitcache.js           # Persistent OPFS JIT translation cache
│           └── rv.sha256             # SHA-256 digest of /bin/rv for JIT cache validation
├── runtime/
│   ├── adapters/                     # WasmLinuxAdapter.ts (boot, OPFS, session provisioning, VirGL wrappers)
│   ├── filesystem/                   # OpfsManager.ts (OPFS block storage & .wlbk backup/restore)
│   └── profiles/                     # desktopProfiles.ts (KDE desktop profile definitions)
├── scripts/                          # Guest network relay + rootfs/image build & packaging scripts
├── docs/                             # Architecture, licensing, and phase execution reports
├── infrastructure/                   # COOP/COEP hosting & relay configs
├── tests/                            # Playwright & Node acceptance, integrity, and qualification suites
└── README.md
```

---

## 4. Getting Started

### Prerequisites

- **Node.js 18+** (tested on Node v24)
- **Desktop Browser:** **Microsoft Edge** or **Google Chrome** (with `SharedArrayBuffer`, `Cross-Origin Isolation`, `WebGL2`, and `OPFS` enabled)
- *(Optional, Windows hybrid-graphics laptops)* Assign `msedge.exe` / `chrome.exe` to **High performance** in **Windows Settings → System → Display → Graphics** so WebGL2 uses your discrete GPU (e.g., NVIDIA RTX) rather than integrated graphics.

### Local Development Setup

1. **Install frontend dependencies:**
   ```bash
   cd apps/web
   npm install
   ```

2. **Start the Guest Network Relay** (from repository root, in a dedicated terminal):
   ```bash
   node scripts/guest-net-relay.js
   ```

3. **Start the Vite development server** (with required COOP/COEP headers):
   ```bash
   cd apps/web
   npm run dev
   ```

4. **Open in browser:**
   Navigate to `http://localhost:3000/`, click any of the six Linux cards, and click **Launch** to boot directly into KDE Plasma.

### Build & Typecheck

```bash
cd apps/web
npx tsc --noEmit
npm run build
```

---

## 5. Testing & Qualification

Run automated integrity and E2E suites from the repository root:

```bash
# Manifest validation, preflight binary checks, and cryptographic integrity
node tests/manifest-validation.test.js
node tests/boot-preflight.test.js
node tests/cryptographic-integrity.test.js

# Phase 16 branding & 6-distro qualification
node tests/test-phase16-branding.js
node tests/test-phase16-1-qualification.js
```

---

## 6. Licensing & Attribution

- **rvwasm Foundation:** GPL-2.0-or-later.
- **linux-wasm:** GPL-2.0-only (based on Joel Severin's `linux-wasm`).
- **Linux Kernel:** GPL-2.0-only.
- **Berkeley SoftFloat 3:** BSD-3-Clause.
- **Musl Libc & Mesa:** MIT.
- **KDE Plasma & Qt:** LGPL-2.1/3.0 & GPL-2.0/3.0.
- Full licensing and trademark separation details are documented in [docs/LICENSING.md](docs/LICENSING.md).
