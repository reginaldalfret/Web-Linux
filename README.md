<p align="center">
  <img src="weblinux-local/apps/web/public/logo.png" alt="Web Linux Logo" width="140" />
</p>

<h1 align="center">Web Linux</h1>

<p align="center">
  <strong>Your Linux. Your Browser. No Installation.</strong>
</p>

A client-side operating system platform that lets anyone launch genuine graphical Linux desktops directly inside a modern web browser — without installing Linux, creating an account, paying for cloud VMs, or configuring hypervisors.

Execution occurs 100% locally on the visitor's computer via WebAssembly, WebGL2/WebGPU, and the Origin Private File System (OPFS), wrapped in a macOS-inspired glassmorphic UI.

---

## 1. Architectural Highlights

- **Linux Kernel (`wasm64_nommu`):** Linux kernel compiled to 64-bit WebAssembly based on Joel Severin's `linux-wasm` with custom patches for atomic synchronization, signal frames, and sound devices.
- **Process Concurrency:** Multi-threaded process model where every task runs in a Web Worker sharing a single `SharedArrayBuffer` via `Atomics.wait`/`notify`.
- **RISC-V 64 JIT Translation (`rv`):** Executes unmodified `riscv64` ELF packages via a fast RISC-V user-mode JIT translator that compiles hot execution regions into native WebAssembly modules and caches them across visits (`jitcache.bin`).
- **Native WebAssembly Desktop Shell:** KDE Plasma (`plasmashell`), Qt 6, and KDE Frameworks run directly with hardware-accelerated rendering.
- **Wayland Window Compositor (`wlserver`):** JavaScript-based Wayland compositor driving window surfaces, pointer events, XKB keyboard layout translation, and clipboard synchronization to a WebGL2/WebGPU canvas.
- **Persistent Storage Subsystem:** Ext4 filesystem images divided into 1 MiB chunked blocks, fetched on-demand and persisted inside the browser's Origin Private File System (OPFS). User data survives page reloads and browser restarts.

---

## 2. Supported Distributions

| Distribution | Architecture | Desktop Environment | Notes |
|---|---|---|---|
| **Debian Linux** | `riscv64` | KDE Plasma | Stable, reliable, universal baseline with full package support. |
| **Ubuntu Linux** | `riscv64` | KDE Plasma | Popular, easy-to-use desktop with Konsole, Dolphin, and Epiphany. |
| **Arch Linux** | `riscv64` | KDE Plasma | Minimal, cutting-edge rolling-release environment. |
| **openSUSE Tumbleweed** | `riscv64` | KDE Plasma | Rolling, feature-rich distribution with Geeko branding. |
| **Fedora Linux** | `riscv64` | KDE Plasma | Modern, developer-friendly RPM-based desktop. |
| **Alpine Linux** | `riscv64` | KDE Plasma | Lightweight, musl-based, security-focused environment. |

---

## 3. Repository Layout

```text
Web-Linux/
│
├── weblinux-local/
│   ├── apps/
│   │   └── web/                 # React + Vite + TypeScript frontend (macOS glassmorphic UI)
│   │       ├── src/
│   │       │   ├── pages/       # Landing, BootScreen, Desktop, Compatibility, Storage, Docs
│   │       │   ├── components/  # AuroraBackdrop, Navbar, Footer
│   │       │   ├── utils/       # Distro branding & icon mapping
│   │       │   └── styles/      # Tailwind CSS styling
│   │       └── public/
│   │           ├── branding/    # Distro SVG logos & wallpapers
│   │           ├── manifests/   # Distribution metadata specifications
│   │           └── disk/        # Chunked ext4 filesystem manifests
│   ├── runtime/                 # WasmLinuxAdapter, OPFS manager, boot & display bridges
│   ├── docs/                    # Architecture & GPL-2.0 licensing documentation
│   └── tests/                   # Automated manifest, boot, and desktop verification tests
│
└── upstream-rvwasm/             # Kernel, rv JIT, wlserver Wayland compositor, & WebGPU/vrend
```

---

## 4. Getting Started

### Prerequisites

- Node.js 18+ (tested on Node v24)
- Recent desktop browser: Google Chrome, Microsoft Edge, or Brave Browser (for `SharedArrayBuffer` & OPFS support)

### Development Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Start the local development server with COOP/COEP isolation:**
   ```bash
   npm run dev
   ```

3. **Open in browser:**
   Navigate to `http://localhost:3000`

### Build Web Frontend

```bash
npm --prefix weblinux-local/apps/web run build
```

---

## 5. Licensing & Attribution

- **rvwasm Foundation:** GPL-2.0-or-later. Copyright (c) 2026 Swap (`https://plasmaontheweb.com`).
- **linux-wasm:** GPL-2.0-only. Copyright (c) Joel Severin (`https://github.com/joelseverin/linux-wasm`).
- **Linux Kernel:** GPL-2.0-only. Copyright Linus Torvalds and contributors.
- **Berkeley SoftFloat 3:** BSD-3-Clause.
- **Musl Libc & Mesa:** MIT.
- **KDE Plasma & Qt:** LGPL-2.1/3.0 & GPL-2.0/3.0.
- Complete licensing compliance obligations, source distribution notices, and trademark separation terms are detailed in [weblinux-local/docs/LICENSING.md](weblinux-local/docs/LICENSING.md).
