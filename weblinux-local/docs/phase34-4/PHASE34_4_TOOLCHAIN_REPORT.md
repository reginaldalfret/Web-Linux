# Phase 34.4 Toolchain Report

- **LLVM**: 22.0.0git with `HwjsCoroutinize`, `HwjsEHPreLower`, `HwjsRetAttrTruth`.
- **Drivers**: `brintcc`, `brintc++`, `brintld`, `brintar`, `brintconfigure`, `brintmake`.
- **Targets**: `wasm32-hwjs-linux-gnu` (`glibc 2.43`) and `wasm32-hwjs-linux-musl` (`musl 1.2.5`).
- **Note**: Gnulib `stackvma.c` packages (`grep-3.11`, `diffutils-3.10`) require `STACK_DIRECTION -1` in `config.h`; `xz-5.6.2` requires `--enable-threads=posix`; `glibc/patch-2.7.6` requires `ac_cv_func_timegm=yes`.
