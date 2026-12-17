"use client";

/**
 * کارت «وضعیت همگام‌سازی دپارتمان‌ها» — DIR-SYNERGY-MASTER (فاز دوم/۲ · ۱۴۰۵/۰۹/۳۱)
 * + DIR-ECOSYSTEM-FINAL-ORCHESTRATOR (حکم شورا — رجیستری دینامیک + گرهٔ ملک تبریز)
 * ---------------------------------------------------------------------------
 * تجربهٔ کاربری بدون اصطکاک (Frictionless UI):
 *   · هیچ فرم احراز هویتی (رمز/موبایل/توکن/کد پرسنلی) در تنظیمات نیست — حذف فراکامل
 *     پیشین (DIR-OWNER-ORDER-001) و فرم‌های ARM/PM (این حکم) پابرجاست؛ اعتبارنامه‌ها/
 *     سشن‌ها فقط در خزانهٔ امن سرور زندگی می‌کنند.
 *   · این کارت «صرفاً وضعیت» را نشان می‌دهد (عین دستور شورا):
 *       «MTB: در حال اتصال...» · «دریافت ۲۹٬۵۷۲ آگهی» · «همگام‌سازی موفق»
 *   · گره‌ها از «رجیستری دینامیک دپارتمان‌ها» می‌آیند (MTB · KSH · RLM · AZM · MKT و
 *     دپارتمان‌های آینده) — چرخهٔ Worker رجیستری‌محور است، نه هاردکد.
 *   · استخراج در پس‌زمینه خاموش است (departmentsCycle ← runDepartmentsDiscoveryCycle)
 *     بدون هیچ اقدام مالک؛ وضعیت موتور یکپارچه‌سازی (کشف مالک/متقاضی) زیر هر گره.
 * صداقت (قانون ۱۶): بی‌اعتبارنامه = «در انتظار اعتبارنامهٔ خزانه» — نه عدد جعلی.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Globe, RefreshCw, Loader2, Satellite, CheckCircle2, AlertTriangle, Moon, KeyRound } from "lucide-react";
import { api } from "@/lib/client/api";
import { faDateTime, faNumber } from "@/lib/format";

interface DepartmentStatusRow {
  key: string;
  fa: string;
  short: string;
  dialect: string;
  status: string | null;
  updatedAt: string | null;
  rows: { listings: number; experts: number; requests: number };
}

interface DiscoveryRow {
  key: string;
  state: string;
  detail: string | null;
  hasCredentials: boolean;
  ownerComplete: number;
  customerComplete: number;
  updatedAt: string | null;
  /** DIR-MASTER-ECOSYSTEM-ORCHESTRATOR — وضعیت خزانه سشن مادر */
  hasMotherSession: boolean;
  motherSessionVia: string | null;
  motherSessionObtainedAt: string | null;
}

interface DepartmentsStatusResponse {
  ok: boolean;
  departments: DepartmentStatusRow[];
  discovery: DiscoveryRow[];
}

/** وضعیت فارسی سینک عمومی هر دپارتمان */
const SYNC_STATUS_FA: Record<string, string> = {
  running: "در حال اتصال...",
  done: "همگام‌سازی موفق",
  failed: "خطا در همگام‌سازی",
  paused: "توقف موقت",
  idle: "بدون سینک",
};

/** وضعیت فارسی موتور یکپارچه‌سازی (کشف مالک/متقاضی) */
const DISCOVERY_STATE_FA: Record<string, string> = {
  ok: "کشف و ثبت موفق",
  auth_required: "در انتظار اعتبارنامهٔ خزانه",
  auth_failed: "اعتبارنامهٔ ردشده",
  endpoint_not_found: "اندپوینت منبع یافت نشد",
  no_data: "منبع دادهٔ جدید نداشت",
  headless_unavailable: "مرورگر ایزوله در دسترس نیست",
  subscription_required: "نیاز به تمدید اشتراک سامانه",
  idle: "هنوز اجرا نشده",
  network: "سامانه از این سرور در دسترس نیست (مسیر شبکه)",
};

export function DepartmentsSection() {
  const [data, setData] = useState<DepartmentsStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const aliveRef = useRef(true);

  const load = useCallback(async () => {
    try {
      const res = await api<DepartmentsStatusResponse>("/api/crm/departments/status", { timeoutMs: 20_000 });
      if (aliveRef.current) setData(res);
    } catch {
      // بی‌صدا — چراغ‌های نوار اتصال خودشان حقیقت را نشان می‌دهند
    } finally {
      if (aliveRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    void load();
    // DIR-SYNERGY-MASTER — پایش زندهٔ وضعیت (۳۰ث)؛ استخراج خودش در پس‌زمینه خاموش است
    const timer = setInterval(() => void load(), 30_000);
    return () => {
      aliveRef.current = false;
      clearInterval(timer);
    };
  }, [load]);

  const discoveryBy = new Map<string, DiscoveryRow>((data?.discovery ?? []).map((d) => [d.key, d]));

  return (
    <div className="rounded-xl border bg-card p-4 space-y-4" data-testid="departments-sync-status">
      {/* سربرگ کارت — صرفاً وضعیت؛ بدون هیچ فرم/دکمهٔ احراز */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Satellite className="w-5 h-5 text-primary" aria-hidden />
          <div>
            <h2 className="text-sm font-bold">وضعیت همگام‌سازی دپارتمان‌ها</h2>
            <p className="text-[11px] text-muted-foreground">
              چرخهٔ رجیستری دینامیک در پس‌زمینه (MTB · KSH · RLM · AZM · MKT + دپارتمان‌های آینده — آگهی · کارشناس · کشف مالک/متقاضی)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] text-muted-foreground hover:bg-muted/60 transition-colors"
          aria-label="بارگذاری مجدد وضعیت همگام‌سازی"
          data-testid="departments-sync-reload"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden /> تازه‌سازی وضعیت
        </button>
      </div>

      {/* وضعیت هر دپارتمان — سطرهای ساده و خوانا (KSH · RLM · AZM) */}
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 rounded-lg" />
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {(data?.departments ?? []).map((d) => {
            const busy = d.status === "running";
            const done = d.status === "done";
            const failed = d.status === "failed";
            const disc = discoveryBy.get(d.key);
            return (
              <div
                key={d.key}
                className="rounded-lg border bg-card/70 px-3 py-2.5 space-y-1.5"
                data-department-status={d.key}
                title={`${d.short} (${d.fa} · ${d.dialect})`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`inline-flex h-2 w-2 rounded-full flex-none ${
                        busy ? "bg-blue-500 animate-pulse" : done ? "bg-emerald-600" : failed ? "bg-red-600" : "bg-slate-400"
                      }`}
                      aria-hidden
                    />
                    {/* DIR-MKT-EXPAND-002 · گام چهارم — حروف اختصاری دپارتمان (نام کامل در تولتیپ) */}
                    <span className="font-bold text-sm" dir="ltr">{d.short}</span>
                  </div>
                  <Badge
                    variant="outline"
                    className={`gap-1 text-[10px] ${
                      busy
                        ? "border-blue-300 text-blue-700 bg-blue-50"
                        : done
                          ? "border-emerald-300 text-emerald-700 bg-emerald-50"
                          : failed
                            ? "border-red-300 text-red-700 bg-red-50"
                            : "text-muted-foreground"
                    }`}
                  >
                    {busy ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden /> : null}
                    {failed ? <AlertTriangle className="w-3 h-3" aria-hidden /> : null}
                    {done ? <CheckCircle2 className="w-3 h-3" aria-hidden /> : null}
                    {SYNC_STATUS_FA[d.status ?? "idle"] ?? d.status ?? "بدون سینک"}
                  </Badge>
                </div>
                {/* «دریافت N آگهی» — شمار رکورد ثبت‌شدهٔ هر دپارتمان در ملکا */}
                <div className="flex items-center gap-3 flex-wrap text-[11px] text-muted-foreground tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Globe className="w-3 h-3" aria-hidden /> دریافت {faNumber(d.rows.listings)} آگهی
                  </span>
                  <span>{faNumber(d.rows.experts)} کارشناس</span>
                  <span>{faNumber(d.rows.requests)} درخواست</span>
                  {d.updatedAt ? <span className="ms-auto">{faDateTime(d.updatedAt)}</span> : null}
                </div>
                {/* موتور یکپارچه‌سازی (کشف مالک/متقاضی) — خاموش در پس‌زمینه */}
                {disc ? (
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground border-t pt-1.5">
                      <Moon className="w-3 h-3 flex-none" aria-hidden />
                      <span>
                        یکپارچه‌سازی مالک/متقاضی: {DISCOVERY_STATE_FA[disc.state] ?? disc.state}
                        {disc.ownerComplete + disc.customerComplete > 0
                          ? ` — ${faNumber(disc.ownerComplete)} مالک · ${faNumber(disc.customerComplete)} متقاضی`
                          : ""}
                        {disc.updatedAt ? ` · ${faDateTime(disc.updatedAt)}` : ""}
                      </span>
                    </div>
                    {/* DIR-MASTER-ECOSYSTEM-ORCHESTRATOR — خزانه سشن مادر (صرفاً وضعیت؛ بدون فرم) */}
                    <div
                      className="flex items-center gap-1.5 text-[10px]"
                      data-testid={`mother-session-${d.key}`}
                      title={disc.hasMotherSession
                        ? `سشن مرورگر مالک (Cookies + LocalStorage) در خزانهٔ AES-256 — تزریق خودکار به مرورگر Worker بدون تایپ رمز${disc.motherSessionObtainedAt ? ` · آخرین بوت‌استرپ/چرخش: ${faDateTime(disc.motherSessionObtainedAt)}` : ""}`
                        : "سشن مادر هنوز در خزانه ثبت نشده — نخستین ورود پس‌زمینه (اعتبارنامهٔ امن env) آن را خودکار ذخیره می‌کند"}
                    >
                      <KeyRound className="w-3 h-3 flex-none" aria-hidden />
                      {disc.hasMotherSession ? (
                        <span className="text-emerald-700 dark:text-emerald-400">
                          خزانه سشن مادر: فعال (تزریق خودکار{disc.motherSessionVia ? ` · ${disc.motherSessionVia}` : ""})
                        </span>
                      ) : (
                        <span className="text-muted-foreground">خزانه سشن مادر: در انتظار نخستین بوت‌استرپ</span>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {/* یادداشت صداقت (قانون ۱۶) — بدون ساز‌وکار احراز اضافه برای مالک */}
      <p className="text-[10px] leading-relaxed text-muted-foreground">
        گره‌های اکوسیستم از «رجیستری دینامیک دپارتمان‌ها» (جدول DepartmentRegistry) خوانده می‌شوند — افزودن دپارتمان جدید فقط یک رکورد است و
        سیستم خودکار خزانهٔ سشن مادر، موتور Playwright و ثبت داده در M1/M2 را برایش فعال می‌کند. MTB (ملک تبریز) با همان معماری سشن مادر سینک می‌شود:
        زنجیرهٔ توکن ARM/PM مالک در خزانهٔ سشن AES-256-GCM نگه داشته و به مرورگر Worker «تزریق» می‌شود (Context Injection) و داده‌های مالکین/متقاضیان از
        پاسخ‌های داخلی شبکه شکار و در M1/M2 ثبت می‌گردند — بدون هیچ فرم رمز/کد پرسنلی در ملکا. اعتبارنامهٔ دپارتمان‌های جهات فقط از خزانهٔ امن سرور
        (متغیرهای محیطی) خوانده می‌شود؛ نخستین ورود پس‌زمینه سشن مادر را ذخیره و از آن پس Worker همان سشن را تزریق می‌کند.
      </p>
    </div>
  );
}
