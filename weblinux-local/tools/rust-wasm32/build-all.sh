#!/bin/bash
set -euo pipefail
source /root/.cargo/env

REPO="/mnt/e/Web-Linux/weblinux-local"
export PATH="$REPO/tools/rust-wasm32/bin:$PATH"
export BRINTIUM_KERNEL_SRC="/root/brintos-build/linux-in-the-browser/packages/modified/linux"
export BRINTIUM_KERNEL_HEADERS="/root/brintos-build/linux-in-the-browser/distros/common/build/uapi-headers/include"
BRINTCC="/root/brintos-build/brintium/bin/brintcc"
LLVM_AR="/root/brintos-build/brintium/llvm-project/build/bin/llvm-ar"

WS="$REPO/tools/rust-wasm32/workspace"
# Build in /root/brintos-build/p347-ws-target (persistent Linux FS, fast incremental IO)
export CARGO_TARGET_DIR="/root/brintos-build/p347-ws-target"

WITH_TESTS=0
if [[ "${1:-}" == "--with-tests" ]]; then
  WITH_TESTS=1
fi

NOSTD_PKGS=(-p rust-wasm32-smoke -p rust-alloc-test -p weblinux-rust-lib)
STD_PKGS=(-p weblinux-verify)
if [[ "$WITH_TESTS" -eq 1 ]]; then
  STD_PKGS+=(-p weblinux-rust-std-test -p weblinux-info -p weblinux-fs-check -p weblinux-package-audit -p weblinux-rust-bench)
fi

cd "$WS"

for LIBC in musl gnu; do
  TARGET_JSON="$REPO/tools/rust-wasm32/targets/wasm32-hwjs-linux-${LIBC}.json"
  TRIPLE="wasm32-hwjs-linux-${LIBC}"
  if [[ "$WITH_TESTS" -eq 1 ]]; then
    echo "=== [1/4] Building no_std + staticlib test crates for $TRIPLE ==="
    cargo +nightly-2026-05-25 build -j 2 --release --target "$TARGET_JSON" \
      -Z json-target-spec -Z build-std=core,alloc "${NOSTD_PKGS[@]}"
  fi

  echo "=== [2/4] Building std crates for $TRIPLE ==="
  cargo +nightly-2026-05-25 build -j 2 --release --target "$TARGET_JSON" \
    -Z json-target-spec -Z build-std=std,panic_abort "${STD_PKGS[@]}"

  STAGE="/mnt/d/weblinux-disks/p347-staging/${LIBC}"
  rm -rf "$STAGE"
  mkdir -p "$STAGE/usr/bin" "$STAGE/usr/lib"

  REL="$CARGO_TARGET_DIR/$TRIPLE/release"
  cp "$REL/weblinux-verify" "$STAGE/usr/bin/weblinux-verify"
  chmod 755 "$STAGE/usr/bin/weblinux-verify"

  if [[ "$WITH_TESTS" -eq 0 ]]; then
    continue
  fi

  TEST_STAGE="/mnt/d/weblinux-disks/p347-staging-tests/${LIBC}"
  rm -rf "$TEST_STAGE"
  mkdir -p "$TEST_STAGE/usr/bin" "$TEST_STAGE/usr/lib"
  for bin in rust-wasm32-smoke rust-alloc-test weblinux-rust-std-test weblinux-info weblinux-fs-check weblinux-package-audit weblinux-rust-bench; do
    cp "$REL/$bin" "$TEST_STAGE/usr/bin/$bin"
    chmod 755 "$TEST_STAGE/usr/bin/$bin"
  done

  echo "=== [3/4] Building C bench + bidirectional FFI for $TRIPLE ==="
  RUST_LIB_A="$REL/libweblinux_rust_lib.a"
  # Strip any non-bitcode members (like metadata) from staticlib before passing to brintcc
  TMP_A="/tmp/p347_rust_lib_${LIBC}.a"
  TMP_DIR="$(mktemp -d)"
  (cd "$TMP_DIR" && "$LLVM_AR" x "$RUST_LIB_A")
  bc_files=()
  for m in "$TMP_DIR"/*; do
    [[ -f "$m" ]] || continue
    magic="$(od -An -tx1 -N4 "$m" 2>/dev/null | tr -d ' \n')"
    if [[ "$magic" == "4243c0de" || "$magic" == "dec0170b" ]]; then
      bc_files+=("$m")
    fi
  done
  "$LLVM_AR" rcs "$TMP_A" "${bc_files[@]}"
  rm -rf "$TMP_DIR"

  if [[ "$LIBC" == "gnu" ]]; then
    "$BRINTCC" -mlibc=glibc -O2 "$REPO/tools/rust-wasm32/c-bench/weblinux_c_bench.c" -o "$STAGE/usr/bin/weblinux-c-bench"
    "$BRINTCC" -mlibc=glibc -fPIC -shared "$REPO/tools/rust-wasm32/c-ffi/libweblinux_c.c" -o "$STAGE/usr/lib/libweblinux_c.so"
    "$BRINTCC" -mlibc=glibc -O2 -c "$REPO/tools/rust-wasm32/c-ffi/weblinux_c_calls_rust.c" -o "/tmp/c_calls_rust_gnu.o"
    "$BRINTCC" -mlibc=glibc "/tmp/c_calls_rust_gnu.o" "$TMP_A" -o "$STAGE/usr/bin/weblinux-c-calls-rust"
  else
    "$BRINTCC" -O2 "$REPO/tools/rust-wasm32/c-bench/weblinux_c_bench.c" -o "$STAGE/usr/bin/weblinux-c-bench"
    "$BRINTCC" -O2 -c "$REPO/tools/rust-wasm32/c-ffi/weblinux_c_calls_rust.c" -o "/tmp/c_calls_rust_musl.o"
    "$BRINTCC" "/tmp/c_calls_rust_musl.o" "$TMP_A" -o "$STAGE/usr/bin/weblinux-c-calls-rust"
  fi
  chmod 755 "$STAGE/usr/bin/weblinux-c-bench" "$STAGE/usr/bin/weblinux-c-calls-rust"
done

echo "P347_BUILD_ALL_OK"
ls -lh /mnt/d/weblinux-disks/p347-staging/musl/usr/bin /mnt/d/weblinux-disks/p347-staging/gnu/usr/bin
