# Phase 33 — AOT Differential Test Results

**Suite:** [`tests/phase33/aot-differential.test.mjs`](../../tests/phase33/aot-differential.test.mjs)  
**Result:** **`4/4` passed (`0` failed)** in `229.09 ms` (and `41/41` in the full suite)

- **`Phase 33.1`:** Verified all `57` entries in `RV64_INSTRUCTION_COVERAGE`.
- **`Phase 33.2`:** Differential verification of RV64I ALU, shifts, `*W` sign-extension, `LUI`, `BLT` loop, `SD/LD/LW/LWU`, and out-of-bounds memory trap (`memLimit=16` traps on offset `256`).
- **`Phase 33.3`:** Differential verification of all `8` RV64M instructions across `7` edge cases each (`0`, div-by-zero `+`/`-`, `INT64_MIN / -1`, `INT64_MAX`, `-1`, large 64-bit values).
- **`Phase 33.4`:** `200` deterministic seeded PRNG differential trials (`seed = 0x1337beef`) + controlled rejection of `ECALL` (`0x73`).
