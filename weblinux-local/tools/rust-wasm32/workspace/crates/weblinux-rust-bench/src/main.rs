use std::fs;
use std::hint::black_box;
use std::time::Instant;

fn bench_int() -> (u64, u128) {
    let t0 = Instant::now();
    let mut acc: u64 = 1;
    for i in 1u64..=500_000 {
        acc = acc.wrapping_mul(6364136223846793005).wrapping_add(i);
    }
    (black_box(acc), t0.elapsed().as_micros())
}

fn bench_float() -> (f64, u128) {
    let t0 = Instant::now();
    let mut acc: f64 = 1.0;
    for i in 1..=200_000 {
        acc = acc * 1.000001 + (i as f64) * 0.000001;
        if acc > 1e6 { acc *= 0.5; }
    }
    (black_box(acc), t0.elapsed().as_micros())
}

fn bench_alloc_memcpy() -> (u64, u128) {
    let t0 = Instant::now();
    let mut sum = 0u64;
    for k in 0..200 {
        let mut src = vec![(k & 0xff) as u8; 4096];
        src[0] = (k & 0x7f) as u8;
        let dst = src.clone();
        sum += dst[0] as u64 + dst[4095] as u64;
    }
    (black_box(sum), t0.elapsed().as_micros())
}

fn bench_fs() -> (usize, u128) {
    let t0 = Instant::now();
    let path = "/tmp/p347_rust_fs_bench.bin";
    let data = vec![0x5Au8; 65536];
    let _ = fs::write(path, &data);
    let read_back = fs::read(path).unwrap_or_default();
    let _ = fs::remove_file(path);
    (read_back.len(), t0.elapsed().as_micros())
}

fn main() {
    let (iv, it) = bench_int();
    let (fv, ft) = bench_float();
    let (av, at) = bench_alloc_memcpy();
    let (fsv, fst) = bench_fs();
    println!(
        "RUST_BENCH_OK int_us={} float_us={} alloc_us={} fs_us={} chk={}/{:.2}/{}/{}",
        it, ft, at, fst, iv & 0xffff, fv, av, fsv
    );
}
