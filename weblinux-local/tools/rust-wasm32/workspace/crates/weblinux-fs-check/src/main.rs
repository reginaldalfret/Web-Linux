use std::env;
use std::fs;
use std::io::{Seek, SeekFrom};
use std::path::Path;

fn walk(dir: &Path, files: &mut usize, dirs: &mut usize, bytes: &mut u64) {
    let Ok(rd) = fs::read_dir(dir) else { return; };
    for entry in rd.flatten() {
        let p = entry.path();
        #[cfg(target_env = "gnu")]
        if let Ok(meta) = fs::symlink_metadata(&p) {
            if meta.is_dir() {
                *dirs += 1;
                walk(&p, files, dirs, bytes);
                continue;
            } else if meta.is_file() {
                *files += 1;
                *bytes += meta.len();
                continue;
            }
        }
        if let Ok(ft) = entry.file_type() {
            if ft.is_dir() {
                *dirs += 1;
                walk(&p, files, dirs, bytes);
            } else if ft.is_file() {
                *files += 1;
                if let Ok(mut f) = fs::File::open(&p) {
                    if let Ok(sz) = f.seek(SeekFrom::End(0)) {
                        *bytes += sz;
                    }
                }
            }
        }
    }
}

fn main() {
    let root = env::args().nth(1).unwrap_or_else(|| "/usr/bin".to_string());
    let mut files = 0usize;
    let mut dirs = 0usize;
    let mut bytes = 0u64;
    walk(Path::new(&root), &mut files, &mut dirs, &mut bytes);
    println!("WEBLINUX_FS_CHECK_OK root={} dirs={} files={} bytes={}", root, dirs, files, bytes);
}
