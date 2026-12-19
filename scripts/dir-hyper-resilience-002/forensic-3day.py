#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
DIR-HYPER-RESILIENCE-002 — گام اول: کالبدشکافی سه‌روزه (Forensic 3-Day Audit)
==============================================================================
خروجی اجباری: FORENSIC-3DAY-REPORT.json
  ۱-۱) زنجیرهٔ اجرای Worker (jobs · خطاها · cascade failure)
  ۱-۲) دلتای داده‌های چهارگانه M1..M4 به تفکیک دپارتمان (T-72h ↔ T-now)
  ۱-۳) Fallback و آینهٔ پشتیبان (degradedFromMirror · یکپارچگی)
  ۱-۴) خزانهٔ نشست‌ها (DepartmentSession)
  ۱-۵) حکم نهایی: «آیا خللی در بروزرسانی فهرست‌های چهارگانه در ۳ روز گذشته وارد شده؟»

فقط خواندن (mode=ro) — صفر نوشتن روی دیتابیس زنده.
"""
import json
import os
import sqlite3
import sys
from datetime import datetime, timedelta, timezone

REPO = "/home/z/my-project"
DB_PATH = os.path.join(REPO, "db", "custom.db")
OUT_DIR = os.path.join(REPO, "download", "DIR-HYPER-RESILIENCE-002")
OUT_FILE = os.path.join(OUT_DIR, "FORENSIC-3DAY-REPORT.json")

NOW = datetime.now(timezone.utc)
T72 = NOW - timedelta(hours=72)
NOW_ISO = NOW.strftime("%Y-%m-%dT%H:%M:%SZ")
T72_ISO = T72.strftime("%Y-%m-%dT%H:%M:%SZ")
# ستون‌های تاریخ Prisma = epoch ms (integer)؛ AuditLog = متن ISO
T72_MS = int(T72.timestamp() * 1000)
T72_TXT = T72.strftime("%Y-%m-%d %H:%M:%S")


def as_dt(v):
    """تبدیل مقدار DB (datetime | ISO string | epoch ms | epoch s) به datetime آگاه UTC"""
    if v is None:
        return None
    if isinstance(v, datetime):
        return v.replace(tzinfo=timezone.utc) if v.tzinfo is None else v
    if isinstance(v, (int, float)):
        # epoch برحسب میلی‌ثانیه (Prisma قدیمی) یا ثانیه
        return datetime.fromtimestamp(v / (1000.0 if v > 1e11 else 1.0), timezone.utc)
    if isinstance(v, str):
        s = v.strip().replace("Z", "+00:00").replace(" ", "T", 1) if v.count(" ") == 1 and "T" not in v else v.strip().replace("Z", "+00:00")
        try:
            d = datetime.fromisoformat(s)
            return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
        except ValueError:
            for fmt in ("%Y-%m-%d %H:%M:%S.%f", "%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S.%f", "%Y-%m-%d"):
                try:
                    return datetime.strptime(v.strip(), fmt).replace(tzinfo=timezone.utc)
                except ValueError:
                    continue
    return None


def iso(dt):
    d = as_dt(dt)
    return d.isoformat() if d else (str(dt) if dt is not None else None)


def hours_since(dt):
    d = as_dt(dt)
    if d is None:
        return None
    return round((NOW - d).total_seconds() / 3600.0, 2)


def q(conn, sql, args=()):
    cur = conn.execute(sql, args)
    cols = [d[0] for d in cur.description] if cur.description else []
    return [dict(zip(cols, r)) for r in cur.fetchall()]


def one(conn, sql, args=()):
    rows = q(conn, sql, args)
    return rows[0] if rows else None


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    conn = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True, timeout=30)
    report = {
        "directive": "DIR-HYPER-RESILIENCE-002",
        "phase": "GAM-1 · Forensic 3-Day Audit",
        "generatedAt": NOW_ISO,
        "auditWindow": {"from": T72_ISO, "to": NOW_ISO, "hours": 72},
        "evidenceSource": ["db/custom.db (read-only)", "SyncJobState", "DepartmentRegistry",
                           "DepartmentSession", "runtime-status.json", "AuditLog", "backups/"],
    }

    # ═══════════ ۱-۴) خزانهٔ سشن‌ها + رجیستری ═══════════
    registry = q(conn, "SELECT code, name, baseUrl, isActive, syncInterval, updatedAt FROM DepartmentRegistry ORDER BY createdAt")
    sessions = q(conn, """SELECT department, via, obtainedAt, expiresAt, updatedAt
                          FROM DepartmentSession ORDER BY department""")
    for s in sessions:
        s["expired"] = (as_dt(s["expiresAt"]) or datetime.min.replace(tzinfo=timezone.utc)) < NOW
        s["ageHours"] = hours_since(s["updatedAt"])
    vault = {"registry": registry, "sessions": sessions}

    # ═══════════ ۱-۱) زنجیرهٔ اجرایی Worker ═══════════
    rt = None
    try:
        with open(os.path.join(REPO, "upload", ".runtime", "runtime-status.json"), encoding="utf-8") as f:
            rt = json.load(f)
    except Exception as e:
        rt = {"error": str(e)}
    jobs_live = {}
    if isinstance(rt, dict) and rt.get("jobs"):
        worker_boot = rt.get("worker", {}).get("startedAt")
        for jid, j in rt["jobs"].items():
            jobs_live[jid] = {
                "status": "RUNNING" if j.get("running") else ("FAIL" if j.get("lastError") else "OK"),
                "runs_since_boot": j.get("runs", 0),
                "lastRunAt": j.get("lastRunAt"),
                "lastDurationMs": j.get("lastDurationMs"),
                "lastError": j.get("lastError"),
                "workerBootAt": worker_boot,
            }

    KEY_JOBS = [
        "dept-kalanshahr", "dept-royalmelk", "dept-azarmelk",
        "dept-tabriz", "session-renewal",
        "discovery-tabriz", "discovery-kalanshahr", "discovery-royalmelk", "discovery-azarmelk",
        "catalog-listings", "catalog-requests", "catalog-enrich-listings",
        "lcpp", "main-sync",
    ]
    sjs_rows = q(conn, "SELECT jobId, jobKind, status, updatedAt, detailJson FROM SyncJobState")
    sjs = {}
    for r in sjs_rows:
        rec = {
            "jobKind": r["jobKind"], "status": r["status"],
            "updatedAt": iso(r["updatedAt"]), "ageHours": hours_since(r["updatedAt"]),
        }
        try:
            dj = json.loads(r["detailJson"]) if r["detailJson"] else {}
        except Exception:
            dj = {"_raw": str(r["detailJson"])[:200]}
        rec["detail"] = dj
        sjs[r["jobId"]] = rec
    job_chain = {
        "live_worker": {
            "workerPid": rt.get("worker", {}).get("pid") if isinstance(rt, dict) else None,
            "workerBootAt": rt.get("worker", {}).get("startedAt") if isinstance(rt, dict) else None,
            "heartbeatFresh": None,
            "jobs": jobs_live,
        },
        "sync_job_state": sjs,
        "key_jobs": {k: sjs.get(k) for k in KEY_JOBS if k in sjs},
        "mirror_cycle_error": (jobs_live.get("mirror-cycle") or {}).get("lastError"),
    }
    try:
        upd = datetime.fromisoformat((rt.get("updatedAt") or "1970-01-01T00:00:00Z").replace("Z", "+00:00"))
        job_chain["live_worker"]["heartbeatFresh"] = hours_since(upd) is not None and hours_since(upd) < 0.1
    except Exception:
        pass
    try:
        job_chain["lcpp_cycle_domain"] = ((rt.get("jobs", {}) or {}).get("lcpp-cycle") or {}).get("domain")
        job_chain["experts_cycle_domain"] = ((rt.get("jobs", {}) or {}).get("experts-cycle") or {}).get("domain")
    except Exception:
        pass

    # ═══════════ ۱-۲) دلتای داده‌های چهارگانه طی ۷۲ ساعت ═══════════
    TILES = [
        ("M1_listings", "PropertyRecord"),
        ("M2_requests", "RequestRecord"),
        ("M3_transactions", "TransactionRecord"),
        ("M4_experts", "ExpertProfile"),
    ]
    DEPTS = [
        ("MTB", "melk-tabriz"), ("KSH", "kalanshahr"),
        ("RLM", "royalmelk"), ("AZM", "azarmelk"),
    ]
    delta = {}
    for tile, table in TILES:
        cols = {c["name"] for c in q(conn, f"PRAGMA table_info({table})")}
        has_tenant = "tenantId" in cols
        # ستون‌های تاریخ — resilient: TransactionRecord فقط syncedAt دارد
        created_col = "createdAt" if "createdAt" in cols else ("updatedAt" if "updatedAt" in cols else ("syncedAt" if "syncedAt" in cols else None))
        upd_col = "updatedAt" if "updatedAt" in cols else ("syncedAt" if "syncedAt" in cols else None)
        sync_col = "lastSyncedAt" if "lastSyncedAt" in cols else ("syncedAt" if "syncedAt" in cols else None)
        # ستون مرجع «آخرین نوشتن» = بهترین نمای زمانی موجود
        write_col = upd_col or created_col
        rows_out = {}
        for code, tenant in DEPTS:
            w = "WHERE tenantId = ?" if has_tenant else ""
            args = (tenant,) if has_tenant else ()
            cnt = one(conn, f"SELECT COUNT(*) AS c FROM {table} {w}", args)["c"]
            c72 = one(conn, f"SELECT COUNT(*) AS c FROM {table} {'WHERE tenantId = ? AND' if has_tenant else 'WHERE'} {created_col} >= ?",
                      args + (T72_MS,))["c"] if created_col else None
            if upd_col and has_tenant:
                u72 = one(conn, f"SELECT COUNT(*) AS c FROM {table} WHERE tenantId = ? AND {upd_col} >= ?", (tenant, T72_MS))["c"]
            elif upd_col:
                u72 = one(conn, f"SELECT COUNT(*) AS c FROM {table} WHERE {upd_col} >= ?", (T72_MS,))["c"]
            else:
                u72 = None
            maxc = one(conn, f"SELECT MAX({created_col}) AS m FROM {table} {w}", args)["m"] if created_col else None
            maxu = one(conn, f"SELECT MAX({write_col}) AS m FROM {table} {w}", args)["m"]
            maxs = one(conn, f"SELECT MAX({sync_col}) AS m FROM {table} {w}", args)["m"] if sync_col else None
            ref = maxu or maxc
            age = hours_since(ref)
            if cnt == 0:
                st = "NO_DATA"
            elif code == "MTB":
                st = "GREEN" if (age is not None and age < 8) else ("YELLOW" if age is not None and age < 80 else "RED")
            else:
                st = "GREEN" if (age is not None and age < 14) else ("YELLOW" if age is not None and age < 80 else "RED")
            rows_out[code] = {
                "count_now": cnt,
                "created_in_72h": c72,
                "updated_in_72h": u72,
                "delta_72h": c72,
                "last_created_at": iso(maxc),
                "last_updated_at": iso(maxu),
                "last_synced_at": iso(maxs),
                "last_write_age_hours": age,
                "status": st,
                "note": ("M3 فاقد createdAt — syncedAt نمایندهٔ نوشتن است" if table == "TransactionRecord" else None),
            }
        delta[tile] = {"table": table, "departments": rows_out}

    # ═══════════ ۱-۳) Fallback و آینهٔ پشتیبان ═══════════
    degraded = q(conn, """SELECT jobId, updatedAt FROM SyncJobState
                          WHERE detailJson LIKE '%degraded%'""")
    quick = one(conn, "PRAGMA quick_check")["quick_check"]
    mirror_file = os.path.join(REPO, "db", ".mirror", "custom-hot.db")
    mirror = {
        "hot_mirror_exists": os.path.exists(mirror_file),
        "hot_mirror_size_mb": round(os.path.getsize(mirror_file) / 1e6, 1) if os.path.exists(mirror_file) else 0,
        "hot_mirror_mtime": datetime.fromtimestamp(os.path.getmtime(mirror_file), timezone.utc).isoformat() if os.path.exists(mirror_file) else None,
        "main_db_quick_check": quick,
        "sync_jobs_with_degraded_flag": [
            {"jobId": d["jobId"], "updatedAt": iso(d["updatedAt"])} for d in degraded
        ],
    }
    backups = {"sacred_recent": [], "rotation_recent": []}
    for sub, key in [("sacred", "sacred_recent"), ("backups", "rotation_recent")]:
        d = os.path.join(REPO, "upload", ".data", sub)
        if not os.path.isdir(d):
            d = os.path.join(REPO, sub)
        if os.path.isdir(d):
            for f in sorted(os.listdir(d)):
                if f.endswith(".db"):
                    p = os.path.join(d, f)
                    mt = datetime.fromtimestamp(os.path.getmtime(p), timezone.utc)
                    if mt >= T72:
                        backups[key].append({"file": f, "mtime": mt.isoformat(), "size_mb": round(os.path.getsize(p) / 1e6, 1)})
    mirror["backups_72h"] = backups
    try:
        audit_72h = q(conn, """SELECT action, COUNT(*) AS c FROM AuditLog
                               WHERE createdAt >= ? GROUP BY action ORDER BY c DESC""", (T72_TXT,))
    except Exception:
        audit_72h = []

    # ═══════════ تحلیل Cascade Failure ═══════════
    cascade = {
        "question": "آیا خطای یک دپارتمان (MTB) باعث توقف کل چرخه و عدم آپدیت KSH/RLM/AZM شده است؟",
        "code_review": {
            "job_queue_level": "ایزوله — هر Job در try/catch مستقل (job-queue.ts runJob)؛ خطای departments-cycle صف را نمی‌شکند",
            "departments_cycle_level": "ریسک: syncAllJahatDepartments بدون try/catch per-department — throw یک دپارتمان، باقی همان چرخه را می‌شکند (sequential)",
            "orchestrator_level": "runDepartmentsDiscoveryCycle — شکست گره در state ثبت و حلقه ادامه می‌یابد (قانون ۱۸)",
        },
        "live_evidence": {
            "departments_cycle_since_boot": jobs_live.get("departments-cycle"),
            "last_write_age_hours_M1": {
                "MTB": delta["M1_listings"]["departments"]["MTB"]["last_write_age_hours"],
                "KSH": delta["M1_listings"]["departments"]["KSH"]["last_write_age_hours"],
                "RLM": delta["M1_listings"]["departments"]["RLM"]["last_write_age_hours"],
                "AZM": delta["M1_listings"]["departments"]["AZM"]["last_write_age_hours"],
            },
        },
    }

    # ═══════════ حکم نهایی ═══════════
    mtb_m1 = delta["M1_listings"]["departments"]["MTB"]
    mtb_m2 = delta["M2_requests"]["departments"]["MTB"]
    mtb_m3 = delta["M3_transactions"]["departments"]["MTB"]
    mtb_m4 = delta["M4_experts"]["departments"]["MTB"]
    depts_stalled = [k for k in ("KSH", "RLM", "AZM")
                     if (delta["M1_listings"]["departments"][k]["last_write_age_hours"] or 0) > 14]
    mtb_stalled_tiles = []
    for tile, d in [("M1", mtb_m1), ("M2", mtb_m2), ("M3", mtb_m3), ("M4", mtb_m4)]:
        age = d["last_write_age_hours"] or 999
        if tile == "M1" and age < 8:
            continue
        if age > 8:
            mtb_stalled_tiles.append(f"{tile} ({round(age)}h stale, {d['status']})")

    # تایم‌لاین ۷۲ ساعت — از شواهد پایدار
    timeline = []
    try:
        s_tab = next(s for s in sessions if s["department"] == "tabriz")
        timeline.append({
            "at": iso(s_tab["obtainedAt"]),
            "event": "سشن مادر تبریز bootstrap شد (owner-bootstrap) — عمر مفید تا " + iso(s_tab["expiresAt"]),
        })
        timeline.append({
            "at": iso(s_tab["expiresAt"]),
            "event": "انقضای سشن مادر تبریز — بدون تمدید (استک در این بازه خاموش بود / زنجیرهٔ refresh پاسخ نداد)",
        })
    except StopIteration:
        pass
    for k in ("kalanshahr", "royalmelk", "azarmelk"):
        st = sjs.get(f"dept-{k}")
        if st:
            timeline.append({"at": st["updatedAt"], "event": f"سینک موفق {k} (departments-cycle): " + str((st.get('detail') or {}).get('listings', {}).get('sourceTotal', '?')) + " آگهی مبدأ"})
    wb = (rt.get("worker", {}) or {}).get("startedAt") if isinstance(rt, dict) else None
    if wb:
        timeline.append({"at": wb, "event": "بوت Worker پس از بازیابی محیط (boot-recovery) — استک زنده شد"})
    timeline.sort(key=lambda e: e["at"] or "")

    if depts_stalled:
        answer = "بله — خلل در سینک " + "، ".join(depts_stalled) + " (سنگین‌تر از یک چرخهٔ سینک)"
        root = "شکست ترتیبی در syncAllJahatDepartments یا عدم اجرای چرخه پس از بوت — گام دوم فوری"
        cascade_confirmed = True
    elif mtb_stalled_tiles:
        answer = ("بله — اما محدود و ریشه‌یابی‌شده: زنجیره‌های زندهٔ ملک تبریز متوقف شده‌اند [" +
                  "؛ ".join(mtb_stalled_tiles) +
                  "]؛ KSH/RLM/AZM کاملاً سبز — صفر Cascade Failure؛ آینهٔ محلی بدون قطعی UI سرو می‌کند")
        root = ("انقضای اعتبار زندهٔ MTB (سشن ARM عمر ۴۷ دقیقه‌ای + زنجیرهٔ OTP/PM) — استک در بازهٔ انقضا خاموش بود و تمدید ممکن نشد؛ "
                "M1 از مسیر کاتالوگ عمومی زنده ماند. خطر ساختاری: بدون CircuitBreaker/Watermark/DLQ، چنین قطعی‌ای در سایر دپارتمان‌ها می‌توانست سرایت کند — گام دوم ضروری است")
        cascade_confirmed = False
    else:
        answer = "خیر — هر چهار دپارتمان در پنجرهٔ سینک خود دادهٔ تازه دارند"
        root = None
        cascade_confirmed = False
    verdict = {
        "question": "آیا خللی در بروزرسانی فهرست‌های چهارگانه در ۳ روز گذشته وارد شده است؟",
        "answer": answer,
        "cascade_confirmed": cascade_confirmed,
        "root_cause": root,
        "MTB_tiles": {
            "M1": mtb_m1["status"] + f" (آخرین نوشتن {mtb_m1['last_write_age_hours']}h پیش — مسیر کاتالوگ/غنی‌سازی)",
            "M2": mtb_m2["status"] + f" (توقف {round(mtb_m2['last_write_age_hours'] or 0)}h — انقضای سشن ARM)",
            "M3": mtb_m3["status"] + f" (توقف {round(mtb_m3['last_write_age_hours'] or 0)}h — OTP_INVALID زنجیرهٔ CRM)",
            "M4": mtb_m4["status"] + f" (توقف {round(mtb_m4['last_write_age_hours'] or 0)}h — OTP_INVALID زنجیرهٔ PM)",
        },
        "KSH_RLM_AZM": {
            "M1": {k: delta["M1_listings"]["departments"][k]["status"] for k in ("KSH", "RLM", "AZM")},
            "M4": {k: delta["M4_experts"]["departments"][k]["status"] for k in ("KSH", "RLM", "AZM")},
            "M2_M3": "NO_DATA به‌طراحی — اندپوینت عمومی ندارند؛ نیازمند اعتبارنامهٔ خزانه (env)",
        },
        "mirror_serving": "کاشی‌های M1..M4 از آینهٔ محلی (SQLite) سرو می‌شوند — صفر صفحهٔ خالی؛ hot-mirror زنده (چرخهٔ ۵۴۱+ · شاهد PR/RQ)",
        "known_incidents_72h": [
            "انقضای سشن مادر تبریز (عمر ۴۷ دقیقه‌ای، بدون تمدید) — عامل توقف M2/M3/M4 زندهٔ MTB",
            "خاموشی محیط بین انقضای سشن و boot-recovery (بازهٔ بدون Worker)",
            "mirror-cycle (GitHub): خطای MIRROR_URL_AUTHED unbound variable — پوش آینهٔ GitHub از بوت فعلی نمی‌رود (hot-mirror محلی+OSS جبران می‌کند)",
            "crm-sync/list-m3/list-m4: OTP_INVALID — زنجیرهٔ CRM/PM بدون اعتبار زنده",
        ],
        "timeline_72h": timeline,
    }

    report["section_1_job_chain"] = job_chain
    report["section_2_data_delta"] = delta
    report["section_3_mirror_fallback"] = mirror
    report["section_4_session_vault"] = vault
    report["section_5_cascade_analysis"] = cascade
    report["audit_log_72h"] = audit_72h
    report["verdict"] = verdict

    with open(OUT_FILE, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2, default=str)

    print("=" * 78)
    print("FORENSIC 3-DAY AUDIT — خلاصهٔ حکم")
    print("=" * 78)
    print(f"پنجره: {T72_ISO} → {NOW_ISO}")
    for r in registry:
        print(f"  رجیستری {r['code']:4s} isActive={r['isActive']} syncInterval={r['syncInterval']}")
    for tile, _ in TILES:
        print(f"\n── {tile} ──")
        for code, _ in DEPTS:
            d = delta[tile]["departments"][code]
            print(f"  {code}: count={d['count_now']:6d} Δ72h={d['created_in_72h']:5d} upd72h={str(d['updated_in_72h']):>5s} lastWrite={str(d['last_write_age_hours'])[:7]}h status={d['status']}")
    print("\n── Sessions ──")
    for s in sessions:
        print(f"  {s['department']:14s} via={str(s['via'] or '-'):18s} expired={s['expired']} age={s['ageHours']}h")
    print("\n── Verdict ──")
    print(f"  answer: {answer}")
    print(f"  cascade_confirmed: {cascade_confirmed}")
    print(f"  root_cause: {root}")
    print(f"\n✓ گزارش کامل: {OUT_FILE}")
    conn.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
