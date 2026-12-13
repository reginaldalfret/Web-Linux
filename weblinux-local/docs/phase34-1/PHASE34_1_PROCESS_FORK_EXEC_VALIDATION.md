# Phase 34.1 — Process `fork()` & `execve()` Validation

- **Mechanism:** `HwjsCoroutinize` reifies call frames in linear memory (`__hwjs_frame_alloc`, `__hwjs_set_parked`, `hwjs_suspend.park`), allowing `fork()` to copy process linear memory and resume child continuations at arbitrary call depth without JSPI or Asyncify.
- **Verified Workload:** Executed `(echo FORK_PIPE_OK) | cat` inside the booted `arch/wasm32` Linux 6.12 BusyBox shell, returning `FORK_PIPE_OK` and exiting cleanly.
