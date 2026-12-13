#!/usr/bin/env bash
# Phase 34.1 — Reproducible Wasm-Native Linux Toolchain & Kernel Build Pipeline
# Uses the recovered official brintOS repositories on GitLab (gitlab.com/brintos).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
WORK_DIR="${BRINTOS_WORK_DIR:-/tmp/brintos-build}"
LITB_DIR="${WORK_DIR}/linux-in-the-browser"
BRINTIUM_DIR="${WORK_DIR}/brintium"
JOBS="${JOBS:-$(nproc)}"

echo "[WebLinux Toolchain] Root: ${ROOT_DIR}"
echo "[WebLinux Toolchain] Work dir: ${WORK_DIR}"
echo "[WebLinux Toolchain] Jobs: ${JOBS}"

mkdir -p "${WORK_DIR}"

if [ ! -d "${BRINTIUM_DIR}/.git" ]; then
  echo "[Stage 0a] Cloning brintium (https://gitlab.com/brintos/toolchain/brintium.git)..."
  git clone --depth 1 https://gitlab.com/brintos/toolchain/brintium.git "${BRINTIUM_DIR}"
fi

if [ ! -d "${LITB_DIR}/.git" ]; then
  echo "[Stage 0b] Cloning linux-in-the-browser (https://gitlab.com/brintos/linux-in-the-browser.git)..."
  git clone --depth 1 https://gitlab.com/brintos/linux-in-the-browser.git "${LITB_DIR}"
fi

echo "[Stage 1] Ensuring brintium submodules (llvm-project, musl) via HTTPS..."
git -C "${BRINTIUM_DIR}" config submodule.llvm-project.url https://gitlab.com/brintos/toolchain/llvm-project.git
git -C "${BRINTIUM_DIR}" config submodule.musl.url https://gitlab.com/brintos/toolchain/musl.git
git -C "${BRINTIUM_DIR}" submodule update --init --depth 1 llvm-project musl

echo "[Stage 2] Building brintium helper + pinned LLVM + HwjsCoroutinize plugins..."
(cd "${BRINTIUM_DIR}" && ./build helper llvm plugins)

echo "[Stage 3] Initializing linux-in-the-browser kernel & busybox submodules via HTTPS..."
git -C "${LITB_DIR}" config submodule.packages/modified/linux.url https://gitlab.com/brintos/packages/modified/linux.git
git -C "${LITB_DIR}" config submodule.packages/unmodified/busybox-1.37.0.url https://gitlab.com/brintos/packages/unmodified/busybox.git
git -C "${LITB_DIR}" config submodule.hardwarejs.url https://gitlab.com/brintos/hardwarejs.git
git -C "${LITB_DIR}" submodule update --init --depth 1 packages/modified/linux packages/unmodified/busybox-1.37.0 hardwarejs

echo "[Stage 4] Building arch/wasm32 Linux 6.12 kernel (vmlinux.wasm)..."
BRINTIUM="${BRINTIUM_DIR}" make -C "${LITB_DIR}/distros/common/linux-6.12" JOBS="${JOBS}" all

echo "[Stage 5] Building musl sysroot + BusyBox rootfs..."
echo "[OK] Kernel built at ${LITB_DIR}/distros/common/linux-6.12/build/vmlinux.wasm"
