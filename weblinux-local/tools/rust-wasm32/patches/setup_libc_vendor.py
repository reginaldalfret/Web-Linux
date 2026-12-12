import os
import re
import shutil

src = "/root/.cargo/registry/src/index.crates.io-1949cf8c6b5b557f/libc-0.2.185"
dst = "/root/brintos-build/rust-vendor/libc-0.2.185"
syscall_h = "/root/brintos-build/brintium/sysroot/musl-src/arch/wasm32/bits/syscall.h.in"

if os.path.exists(dst):
    shutil.rmtree(dst)
os.makedirs("/root/brintos-build/rust-vendor", exist_ok=True)
shutil.copytree(src, dst)

# Parse exact Linux 6.12 wasm32 syscall numbers from brintium musl-src
syscalls = {}
for line in open(syscall_h, "r"):
    m = re.match(r"^\s*#define\s+__NR_([A-Za-z0-9_]+)\s+(\d+)", line)
    if m:
        syscalls[m.group(1)] = m.group(2)

def patch_syscalls(mod_rs_path):
    txt = open(mod_rs_path, "r").read()
    def repl(m):
        name = m.group(1)
        if name in syscalls:
            return f"pub const SYS_{name}: c_long = {syscalls[name]};"
        return m.group(0)
    txt = re.sub(r"pub const SYS_([A-Za-z0-9_]+): c_long = \d+;", repl, txt)
    open(mod_rs_path, "w").write(txt)

# 1. Patch gnu/b32/wasm32
riscv_gnu = os.path.join(dst, "src/unix/linux_like/linux/gnu/b32/riscv32")
wasm32_gnu = os.path.join(dst, "src/unix/linux_like/linux/gnu/b32/wasm32")
shutil.copytree(riscv_gnu, wasm32_gnu)

p1 = os.path.join(dst, "src/unix/linux_like/linux/gnu/b32/mod.rs")
s1 = open(p1, "r").read()
s1 = s1.replace(
    'if #[cfg(target_arch = "riscv32")]',
    'if #[cfg(any(target_arch = "riscv32", target_arch = "wasm32"))]',
    1,
)
old_csky = '''    } else if #[cfg(target_arch = "csky")] {
        mod csky;
        pub use self::csky::*;
    }'''
new_csky = '''    } else if #[cfg(target_arch = "csky")] {
        mod csky;
        pub use self::csky::*;
    } else if #[cfg(target_arch = "wasm32")] {
        mod wasm32;
        pub use self::wasm32::*;
    }'''
assert old_csky in s1
s1 = s1.replace(old_csky, new_csky, 1)
open(p1, "w").write(s1)

p2 = os.path.join(wasm32_gnu, "mod.rs")
s2 = open(p2, "r").read()
s2 = s2.replace("pub const __SIZEOF_PTHREAD_MUTEX_T: usize = 40;", "pub const __SIZEOF_PTHREAD_MUTEX_T: usize = 24;")
s2 = s2.replace("pub const __SIZEOF_PTHREAD_RWLOCK_T: usize = 56;", "pub const __SIZEOF_PTHREAD_RWLOCK_T: usize = 32;")
s2 = s2.replace("pub const __SIZEOF_PTHREAD_BARRIER_T: usize = 32;", "pub const __SIZEOF_PTHREAD_BARRIER_T: usize = 20;")
open(p2, "w").write(s2)
patch_syscalls(p2)

p3 = os.path.join(dst, "src/unix/linux_like/linux/gnu/mod.rs")
s3 = open(p3, "r").read()
s3 = s3.replace('target_arch = "riscv32"', 'target_arch = "riscv32",\n        target_arch = "wasm32"')
open(p3, "w").write(s3)

# 2. Patch musl/b32/wasm32 + musl_v1_2_3 / musl32_time64
p4 = os.path.join(dst, "build.rs")
s4 = open(p4, "r").read()
s4 = s4.replace('target_arch == "hexagon"', 'target_arch == "hexagon" || target_arch == "wasm32"', 1)
open(p4, "w").write(s4)

riscv_musl = os.path.join(dst, "src/unix/linux_like/linux/musl/b32/riscv32")
wasm32_musl = os.path.join(dst, "src/unix/linux_like/linux/musl/b32/wasm32")
shutil.copytree(riscv_musl, wasm32_musl)
patch_syscalls(os.path.join(wasm32_musl, "mod.rs"))

p5 = os.path.join(dst, "src/unix/linux_like/linux/musl/b32/mod.rs")
s5 = open(p5, "r").read()
old_musl_riscv = '''    } else if #[cfg(any(target_arch = "riscv32"))] {
        mod riscv32;
        pub use self::riscv32::*;
    }'''
new_musl_riscv = '''    } else if #[cfg(any(target_arch = "riscv32"))] {
        mod riscv32;
        pub use self::riscv32::*;
    } else if #[cfg(target_arch = "wasm32")] {
        mod wasm32;
        pub use self::wasm32::*;
    }'''
assert old_musl_riscv in s5
s5 = s5.replace(old_musl_riscv, new_musl_riscv, 1)
open(p5, "w").write(s5)

print(f"LIBC_WASM32_PATCHED_WITH_{len(syscalls)}_SYSCALLS")
