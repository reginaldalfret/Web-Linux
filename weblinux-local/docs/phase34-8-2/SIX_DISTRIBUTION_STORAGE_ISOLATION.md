# Six-Distribution Storage Isolation Report

Source: `docs/phase34-8-2/results/persistence-e2e.json` (`next start -p 3104`).

Each distribution stores its writable layer under `OPFS/weblinux/guest-storage/distributions/<distroId>/` and wrote a unique marker to `/home/weblinux/persistence-test/os.txt`. After a hard browser reload, all 6 distributions read only their own marker with zero cross-distribution leakage:

| Distribution | Unique Token | Edge Persisted / Isolated | Chrome Persisted / Isolated |
|---|---|---|---|
| `debian-wasm32` | `DEBIAN_DATA_001` | PASS / PASS | PASS / PASS |
| `ubuntu-wasm32` | `UBUNTU_DATA_001` | PASS / PASS | PASS / PASS |
| `arch-wasm32` | `ARCH_DATA_001` | PASS / PASS | PASS / PASS |
| `fedora-wasm32` | `FEDORA_DATA_001` | PASS / PASS | PASS / PASS |
| `opensuse-wasm32` | `OPENSUSE_DATA_001` | PASS / PASS | PASS / PASS |
| `alpine-wasm32` | `ALPINE_DATA_001` | PASS / PASS | PASS / PASS |
