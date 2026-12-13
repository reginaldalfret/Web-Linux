#![no_std]
#![no_main]

use core::panic::PanicInfo;

unsafe extern "C" {
    fn puts(s: *const u8) -> i32;
}

#[unsafe(no_mangle)]
pub extern "C" fn main(_argc: i32, _argv: *const *const u8) -> i32 {
    unsafe {
        puts(b"RUST_NOSTD_SMOKE_OK\0".as_ptr());
    }
    0
}

#[panic_handler]
fn panic(_: &PanicInfo) -> ! {
    loop {}
}
