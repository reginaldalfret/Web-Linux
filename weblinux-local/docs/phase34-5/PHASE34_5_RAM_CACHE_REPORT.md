# RAM Cache Report

Supports budgets `0/64/128/256/512/1024` MB (128 MB default, 80% soft limit, `navigator.deviceMemory` adaptive hint). During the 6-distro Edge sweep at 256 MB, peak RAM stayed bounded at 255.1 MB with 8 LRU evictions and 0 evictions of retained entries.
