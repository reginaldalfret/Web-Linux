use std::collections::BTreeMap;
use std::env;
use std::fs;
use std::process::Command;
use std::time::{Instant, SystemTime, UNIX_EPOCH};

unsafe extern "C" {
    fn dlopen(filename: *const u8, flags: i32) -> *mut core::ffi::c_void;
    fn dlsym(handle: *mut core::ffi::c_void, symbol: *const u8) -> *mut core::ffi::c_void;
    fn dlclose(handle: *mut core::ffi::c_void) -> i32;
}

fn fib_rec(n: u32) -> u32 {
    if n <= 1 { n } else { fib_rec(n - 1) + fib_rec(n - 2) }
}

fn main() {
    let t0 = Instant::now();
    let args: Vec<String> = env::args().collect();
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    let mut map = BTreeMap::new();
    map.insert("arch", env::consts::ARCH);
    map.insert("os", env::consts::OS);

    let tmp_path = "/tmp/weblinux_rust_std_probe.txt";
    let fs_ok = fs::write(tmp_path, b"RUST_STD_FS_OK\n").is_ok()
        && fs::read_to_string(tmp_path)
            .map(|s| s.trim() == "RUST_STD_FS_OK")
            .unwrap_or(false);
    let _ = fs::remove_file(tmp_path);

    let proc_ok = Command::new("/bin/echo")
        .arg("RUST_PROC_OK")
        .output()
        .map(|o| o.status.success() && String::from_utf8_lossy(&o.stdout).trim() == "RUST_PROC_OK")
        .unwrap_or(false);

    let mut dlopen_val = -1i32;
    if args.iter().any(|a| a == "--dlopen") {
        unsafe {
            let h = dlopen(b"/usr/lib/libweblinux_c.so\0".as_ptr(), 2); // RTLD_NOW=2
            if !h.is_null() {
                let sym = dlsym(h, b"weblinux_c_add\0".as_ptr());
                if !sym.is_null() {
                    let f: extern "C" fn(i32, i32) -> i32 = core::mem::transmute(sym);
                    dlopen_val = f(19, 23);
                }
                dlclose(h);
            }
        }
    }

    let elapsed_us = t0.elapsed().as_micros();
    println!(
        "RUST_STD_OK argc={} now={} arch={} os={} fs_ok={} proc_ok={} fib14={} dlopen={} us={}",
        args.len(),
        now,
        map["arch"],
        map["os"],
        fs_ok,
        proc_ok,
        fib_rec(14),
        dlopen_val,
        elapsed_us
    );
}
