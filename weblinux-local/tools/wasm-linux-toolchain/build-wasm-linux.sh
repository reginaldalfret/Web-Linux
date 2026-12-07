#!/usr/bin/env bash
# Phase 34 — Reproducible Wasm-Native Linux Toolchain & Kernel Build Pipeline
# Requires pinned LLVM fork with HwjsCoroutinize pass + arch/wasm32 Linux kernel source.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TOOLCHAIN_PREFIX="${TOOLCHAIN_PREFIX:-/opt/weblinux-wasm-toolchain}"
KERNEL_SRC="${KERNEL_SRC:-}"
MUSL_SRC="${MUSL_SRC:-}"

echo "[WebLinux Toolchain] Root: ${ROOT_DIR}"
echo "[WebLinux Toolchain] Prefix: ${TOOLCHAIN_PREFIX}"

if [ -z "${KERNEL_SRC}" ] || [ ! -d "${KERNEL_SRC}/arch/wasm32" ]; then
  echo "[BLOCKED] KERNEL_SRC with arch/wasm32 port is not mounted." >&2
  echo "Upstream brintos/hwjs-cc and brintos/llvm-project repositories are currently unavailable." >&2
  exit 2
fi

if [ ! -x "${TOOLCHAIN_PREFIX}/bin/clang" ] || [ ! -x "${TOOLCHAIN_PREFIX}/bin/wasm-ld" ]; then
  echo "[BLOCKED] Pinned LLVM clang + wasm-ld not installed at ${TOOLCHAIN_PREFIX}" >&2
  exit 2
fi

echo "[Stage 1] Building musl wasm32 sysroot..."
if [ -n "${MUSL_SRC}" ] && [ -d "${MUSL_SRC}" ]; then
  make -C "${MUSL_SRC}" ARCH=wasm32 CC="${TOOLCHAIN_PREFIX}/bin/clang" prefix="${TOOLCHAIN_PREFIX}/sysroot" install
fi

echo "[Stage 2] Building arch/wasm32 Linux kernel..."
make -C "${KERNEL_SRC}" ARCH=wasm32 LLVM=1 O="${ROOT_DIR}/.build-wasm32-kernel" defconfig
make -C "${KERNEL_SRC}" ARCH=wasm32 LLVM=1 O="${ROOT_DIR}/.build-wasm32-kernel" -j"$(nproc)"
echo "[OK] Kernel build complete."
