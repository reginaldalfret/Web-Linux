# Adaptive Prefetch Report

`AdaptivePrefetchEngine.ts` provides bounded (max 6 URLs, concurrency 2), `AbortController`-cancellable prefetching that automatically skips/aborts under memory pressure.
