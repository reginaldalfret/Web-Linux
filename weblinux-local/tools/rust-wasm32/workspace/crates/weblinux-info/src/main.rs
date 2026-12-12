use std::env;
use std::fs;

fn read_first_line(path: &str) -> String {
    fs::read_to_string(path)
        .ok()
        .and_then(|s| s.lines().next().map(|l| l.trim().to_string()))
        .unwrap_or_else(|| "unknown".to_string())
}

fn main() {
    let os_release = fs::read_to_string("/etc/os-release").unwrap_or_default();
    let pretty = os_release
        .lines()
        .find(|l| l.starts_with("PRETTY_NAME="))
        .map(|l| l.trim_start_matches("PRETTY_NAME=").trim_matches('"').to_string())
        .unwrap_or_else(|| "WebLinux".to_string());
    let kernel = read_first_line("/proc/version");
    let mem_total = fs::read_to_string("/proc/meminfo")
        .ok()
        .and_then(|s| s.lines().find(|l| l.starts_with("MemTotal:")).map(|l| l.trim().to_string()))
        .unwrap_or_else(|| "unknown".to_string());
    let root_entries = fs::read_dir("/").map(|d| d.count()).unwrap_or(0);

    println!("WEBLINUX_INFO_OK distro=\"{}\" arch={} os={} root_entries={} {}",
        pretty, env::consts::ARCH, env::consts::OS, root_entries, mem_total);
    println!("kernel={}", kernel);
}
