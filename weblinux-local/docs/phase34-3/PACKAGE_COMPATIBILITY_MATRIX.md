# Phase 34.3 — Package Compatibility Matrix

| Package | musl 1.2.5 | glibc 2.43 | Status |
| --- | --- | --- | --- |
| bash 5.2 | PASS | PASS | Verified in Edge & Chrome |
| coreutils 9.5 | PASS | PASS | Verified in Edge & Chrome |
| sed 4.9 | PASS (619 KB) | PASS (374 KB) | Built & staged |
| gzip 1.13 | PASS (390 KB) | PASS (190 KB) | Built & staged |
| tar 1.35 | PASS (1.66 MB) | PASS (1.11 MB) | Verified in Edge & Chrome |
| findutils 4.10.0 | PASS (912 KB) | PASS (577 KB) | Built & staged |
| gawk 5.3.0 | FAIL-MAKE | PASS (1.65 MB) | Staged on glibc distros |
| grep 3.11 | FAIL-MAKE | FAIL-MAKE | Build error documented |
| apt/dpkg/pacman/dnf/zypper/apk, python3, git | BLOCKED | BLOCKED | Upstream deps not cross-compiled |
