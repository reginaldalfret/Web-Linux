use std::fs;

fn exists_file(path: &str) -> bool {
    fs::File::open(path).is_ok()
}

fn main() {
    let busybox_present = exists_file("/bin/busybox") || exists_file("/usr/bin/busybox");
    let has_dpkg = exists_file("/usr/bin/dpkg");
    let has_pacman = exists_file("/usr/bin/pacman");
    let has_rpm = exists_file("/usr/bin/rpm");
    let has_apk = exists_file("/sbin/apk");
    let has_python = exists_file("/usr/bin/python3");
    let has_git = exists_file("/usr/bin/git");

    let os_id = fs::read_to_string("/etc/os-release")
        .ok()
        .and_then(|s| s.lines().find(|l| l.starts_with("ID=")).map(|l| l.trim_start_matches("ID=").trim_matches('"').to_string()))
        .unwrap_or_else(|| "unknown".to_string());

    println!(
        "WEBLINUX_PKG_AUDIT_OK distro={} busybox={} dpkg={} pacman={} rpm={} apk={} python3={} git={}",
        os_id, busybox_present, has_dpkg, has_pacman, has_rpm, has_apk, has_python, has_git
    );
}
