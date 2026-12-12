#![no_std]
#![no_main]

extern crate alloc;

use alloc::boxed::Box;
use alloc::collections::BTreeMap;
use alloc::string::String;
use alloc::vec::Vec;
use core::alloc::{GlobalAlloc, Layout};
use core::panic::PanicInfo;

unsafe extern "C" {
    fn malloc(size: usize) -> *mut u8;
    fn free(ptr: *mut u8);
    fn printf(fmt: *const u8, ...) -> i32;
}

struct LibcAlloc;

unsafe impl GlobalAlloc for LibcAlloc {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        unsafe { malloc(layout.size().max(1)) }
    }
    unsafe fn dealloc(&self, ptr: *mut u8, _layout: Layout) {
        unsafe { free(ptr) }
    }
}

#[global_allocator]
static ALLOC: LibcAlloc = LibcAlloc;

fn fib_coro(n: u32) -> u32 {
    if n <= 1 { n } else { fib_coro(n - 1) + fib_coro(n - 2) }
}

#[unsafe(no_mangle)]
pub extern "C" fn main(_argc: i32, _argv: *const *const u8) -> i32 {
    let mut v = Vec::new();
    for i in 1..=10 {
        v.push(i * i);
    }
    let sum: i32 = v.iter().sum();
    let boxed = Box::new(fib_coro(12));
    let mut map = BTreeMap::new();
    map.insert(String::from("sum"), sum);
    map.insert(String::from("fib12"), *boxed as i32);
    unsafe {
        printf(
            b"RUST_ALLOC_OK sum=%d fib12=%d\n\0".as_ptr(),
            map["sum"],
            map["fib12"],
        );
    }
    0
}

#[panic_handler]
fn panic(_: &PanicInfo) -> ! {
    loop {}
}
