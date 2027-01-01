#!/usr/bin/env python3
"""سنجش توان fsync — طراحی ژورنال بقای فهرستهای چهارگانه (گام ۳)"""
import os, time, tempfile

LINE = '{"v":1,"id":"probe-000001","type":"row","payload":{"id":"x","propertyCode":"P-123","areaName":"ولیعصر","price":85000000000,"tenantId":"melk-tabriz"},"at":"2026-12-30T12:00:00.000Z","actorCode":"probe"}'[:0] or '{"v":1,"id":"probe-000001","type":"row","payload":{"id":"x","propertyCode":"P-123","areaName":"ولیعصر","price":85000000000,"tenantId":"melk-tabriz"},"at":"2026-12-30T12:00:00.000Z","actorCode":"probe"}'

def bench(path, n, fsync_on):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o644)
    t0 = time.time()
    for i in range(n):
        s = LINE.replace("probe-000001", f"probe-{i:07d}")
        os.write(fd, (s + "\n").encode())
        if fsync_on:
            os.fsync(fd)
    if not fsync_on:
        os.fsync(fd)
    dt = time.time() - t0
    os.close(fd)
    size = os.path.getsize(path)
    return dt, size

os.makedirs("/home/z/my-project/db", exist_ok=True)
try:
    os.makedirs("/home/z/my-project/upload/.data", exist_ok=True)
except Exception:
    pass

# db/ — دیسک خود DB (لایهٔ ۱)
n = 1000
dt, size = bench("/home/z/my-project/db/.fsync-probe.tmp", n, True)
print(f"DB-DISK fsync-per-line: {n} خط در {dt:.2f}s → {n/dt:.0f} خط/ثانیه | {size/1e6:.2f}MB")
os.remove("/home/z/my-project/db/.fsync-probe.tmp")

# db/ — بدون fsync (بافر OS)
dt2, size2 = bench("/home/z/my-project/db/.fsync-probe2.tmp", n, False)
print(f"DB-DISK بدون-fsync: {n} خط در {dt2:.2f}s → {n/dt2:.0f} خط/ثانیه | {size2/1e6:.2f}MB")
os.remove("/home/z/my-project/db/.fsync-probe2.tmp")

# یک‌باره (کل دسته در یک write+fsync)
fd = os.open("/home/z/my-project/db/.fsync-probe3.tmp", os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o644)
t0 = time.time()
blob = "\n".join(LINE.replace("probe-000001", f"probe-{i:07d}") for i in range(n)) + "\n"
os.write(fd, blob.encode())
os.fsync(fd)
dt3 = time.time() - t0
os.close(fd)
print(f"DB-DISK یک‌نوشته (دستهٔ {n}): {dt3:.3f}s")
os.remove("/home/z/my-project/db/.fsync-probe3.tmp")

# upload/.data — لایهٔ قلعه (FUSE)
try:
    dt4, size4 = bench("/home/z/my-project/upload/.data/.fsync-probe.tmp", 300, False)
    print(f"FORTRESS (بدون-fsync): 300 خط در {dt4:.2f}s → {300/dt4:.0f} خط/ثانیه")
    os.remove("/home/z/my-project/upload/.data/.fsync-probe.tmp")
except Exception as e:
    print("FORTRESS: خطا —", str(e)[:120])
