#![no_std]

use core::panic::PanicInfo;

#[panic_handler]
fn panic(_: &PanicInfo) -> ! {
    loop {}
}

#[unsafe(no_mangle)]
pub extern "C" fn weblinux_rust_mul(a: i32, b: i32) -> i32 {
    a.wrapping_mul(b)
}

#[unsafe(no_mangle)]
pub extern "C" fn weblinux_rust_checksum(ptr: *const u8, len: usize) -> u32 {
    if ptr.is_null() {
        return 0;
    }
    let slice = unsafe { core::slice::from_raw_parts(ptr, len) };
    let mut h: u32 = 2166136261;
    for &b in slice {
        h ^= b as u32;
        h = h.wrapping_mul(16777619);
    }
    h
}
