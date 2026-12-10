"use client";

/**
 * بخش «دپارتمان‌های املاک (کلانشهر · رویال‌ملک · آذرملک)» در تنظیمات عمومی — PN-087
 * ---------------------------------------------------------------------------
 * دستور مالک ۱۴۰۵/۰۹/۲۱ (گام ششم): «در وضعیت اتصال اپلیکیشن، اتصال سامانه‌های فوق
 * را اضافه کن» — سه چراغ اتصال دپارتمان‌ها در نوار نشانگرها از همین بخش تغذیه
 * می‌شوند (/api/indicators)؛ این بخش مرکز عملیات سینک دپارتمان‌هاست:
 *   · وضعیت اتصال API هر دپارتمان + شمار رکورد M1 (آگهی) و M4 (کارشناسان)
 *   · آخرین سینک (SyncJobState «dept-<key>») + اجرای دستی سینک
 *   · M2 (درخواست) و M3 (معاملات): اندپوینت عمومی ندارند — با اعتبارنامهٔ
 *     حساب مدیر هر دپارتمان در آینده فعال می‌شوند (گام دوم — حکم ادامهٔ مالک)
 * رلهٔ ترموکس لازم نیست (گام پنجم/ب): هر سه API روی اینترنت عمومی در دسترس‌اند.
 */

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Loader2, RotateCcw, Building2, Globe, RefreshCw, Landmark, Home, Info, UserRoundSearch, Phone } from "lucide-react";
import { api } from "@/lib/client/api";
import { faDateTime, faNumber } from "@/lib/format";

interface DepartmentStatusRow {
  key: string;
  fa: string;
  apiBase: string;
  website: string;
  dialect: string;
  jobId: string;
  status: string | null;
  updatedAt: string | null;
  detail: Record<string, unknown> | null;
  rows: { listings: number; experts: number };
  extractable: { listings: boolean; experts: boolean; requests: boolean; transactions: boolean };
}

interface DepartmentsStatusResponse {
  ok: boolean;
  departments: DepartmentStatusRow[];
}

interface SyncStageResponse {
  ok: boolean;
  busy?: boolean;
  message?: string;
  stages?: Array<{
    department: string;
    departmentFa: string;
    ran: boolean;
    listings: { sourceTotal: number; created: number; updated: number; duplicates: number; errors: number; expertUpdates: number } | null;
    experts: { advisorsAtSource: number; created: number; updated: number } | null;
    deep: { attempted: number; enriched: number; failed: number; remaining: number } | null;
    durationMs: number;
    error: string | null;
  }>;
}

/** DIR-OWNER-MOBILE-001 (گام دوم · شاهکار) — وضعیت کشف زندهٔ موبایل مالک */
interface OwnerCoverageRow {
  key: string;
  fa: string;
  total: number;
  ownerComplete: number;
  ownerMobileOnly: number;
}

interface OwnerDiscoveryRunRow {
  key: string;
  fa: string;
  status: string | null;
  updatedAt: string | null;
  detail: {
    ran?: boolean;
    loginMode?: string | null;
    loginError?: string | null;
    ownersAtSource?: number;
    ownersWithMobile?: number;
    estatesMatched?: number;
    recordsUpdated?: number;
    recordsNewlyFilled?: number;
    recordsUnchanged?: number;
    reason?: string;
  } | null;
}

interface OwnerDiscoveryStatusResponse {
  ok: boolean;
  coverage: OwnerCoverageRow[];
  runs: OwnerDiscoveryRunRow[];
}

interface OwnerDiscoveryStage {
  department: string;
  departmentFa: string;
  ran: boolean;
  reason?: string;
  loginMode: string | null;
  loginError: string | null;
  ownersAtSource: number;
  ownersWithMobile: number;
  estatesMatched: number;
  recordsUpdated: number;
  recordsNewlyFilled: number;
  recordsUnchanged: number;
  estateIdsMissing: number;
  errors: string[];
  sample: Array<{ propertyCode: string; ownerName: string | null; ownerMobile: string | null }>;
  durationMs: number;
}

export function DepartmentsSection() {
  const { toast } = useToast();
  const [data, setData] = useState<DepartmentsStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  // DIR-OWNER-MOBILE-001 — کشف زندهٔ موبایل مالک (شاهکار گام دوم)
  const [ownerStatus, setOwnerStatus] = useState<OwnerDiscoveryStatusResponse | null>(null);
  const [discovering, setDiscovering] = useState(false);
  const [discoveryStages, setDiscoveryStages] = useState<OwnerDiscoveryStage[] | null>(null);
  const [discoveryDept, setDiscoveryDept] = useState("kalanshahr");
  const [credPhone, setCredPhone] = useState("");
  const [credPassword, setCredPassword] = useState("");
  const [credCode, setCredCode] = useState("");
  const [credToken, setCredToken] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api<DepartmentsStatusResponse>("/api/crm/departments/status");
      setData(res);
    } catch {
      // بی‌صدا — چراغ‌های نوار اتصال خودشان حقیقت را نشان می‌دهند
    } finally {
      setLoading(false);
    }
  }, []);

  const loadOwnerStatus = useCallback(async () => {
    try {
      const res = await api<OwnerDiscoveryStatusResponse>("/api/crm/departments/owner-discovery");
      setOwnerStatus(res);
    } catch {
      // بی‌صدا — کارت کشف پوشش صادقانهٔ تهی نشان می‌دهد
    }
  }, []);

  useEffect(() => {
    void load();
    void loadOwnerStatus();
  }, [load, loadOwnerStatus]);

  const runSync = useCallback(
    async (department: string) => {
      setSyncing(true);
      try {
        const res = await api<SyncStageResponse>("/api/crm/departments/sync", {
          method: "POST",
          body: { department },
          timeoutMs: 570_000,
        });
        if (res.busy) {
          toast({ title: "سینک در جریان است", description: res.message ?? "اجرای دیگری در پس‌زمینه فعال است." });
        } else if (res.stages) {
          const summary = res.stages
            .map(
              (s) =>
                `${s.departmentFa}: ${faNumber(s.listings?.sourceTotal ?? 0)} آگهی منبع · ${faNumber(s.listings?.created ?? 0)} جدید · ${faNumber(s.experts?.advisorsAtSource ?? 0)} کارشناس`,
            )
            .join(" | ");
          toast({ title: "سینک دپارتمان‌ها انجام شد", description: summary });
        }
        await load();
      } catch (e) {
        toast({ title: "خطا در سینک دپارتمان‌ها", description: e instanceof Error ? e.message : "خطای نامشخص", variant: "destructive" });
      } finally {
        setSyncing(false);
      }
    },
    [toast, load],
  );

  /** DIR-OWNER-MOBILE-001 (گام دوم · شاهکار) — اجرای کشف زندهٔ موبایل مالک:
   *  اعتبارنامه فقط در حافظهٔ فرم است و در هیچ جایی ذخیره نمی‌شود؛ مستقیم به روت
   *  owner-discovery فرستاده می‌شود و پس از اجرا فراموش می‌شود. */
  const runOwnerDiscovery = useCallback(
    async () => {
      setDiscovering(true);
      setDiscoveryStages(null);
      try {
        const credentials: Record<string, unknown> = {};
        if (credPhone.trim()) credentials.phoneNumber = credPhone.trim();
        if (credPassword.trim()) credentials.password = credPassword.trim();
        if (credCode.trim()) credentials.code = credCode.trim();
        if (credToken.trim()) credentials.token = credToken.trim();
        const res = await api<{ ok: boolean; stages: OwnerDiscoveryStage[] }>("/api/crm/departments/owner-discovery", {
          method: "POST",
          body: { department: discoveryDept, credentials },
          timeoutMs: 600_000,
        });
        setDiscoveryStages(res.stages ?? []);
        const s0 = (res.stages ?? [])[0];
        if (s0 && !s0.ran) {
          toast({
            title: "کشف زنده اجرا نشد",
            description: s0.loginError ?? s0.reason ?? "اعتبارنامه لازم است — عدد جعل نمی‌شود (قانون ۱۶).",
          });
        } else if (s0) {
          toast({
            title: `کشف زندهٔ مالک ${s0.departmentFa} انجام شد`,
            description: `${faNumber(s0.ownersAtSource)} مالک در منبع · ${faNumber(s0.estatesMatched)} آگهی منطبق · ${faNumber(s0.recordsNewlyFilled)} موبایل مالک تازه کشف شد.`,
          });
        }
        setCredPassword("");
        setCredCode("");
        await loadOwnerStatus();
      } catch (e) {
        toast({ title: "خطا در کشف زندهٔ مالک", description: e instanceof Error ? e.message : "خطای نامشخص", variant: "destructive" });
      } finally {
        setDiscovering(false);
      }
    },
    [toast, discoveryDept, credPhone, credPassword, credCode, credToken, loadOwnerStatus],
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Building2 className="w-5 h-5 text-primary" aria-hidden />
          <h2 className="text-sm font-bold">دپارتمان‌های املاک (کلانشهر · رویال‌ملک · آذرملک)</h2>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5 h-7 text-[11px]"
            onClick={() => void load()}
            aria-label="بارگذاری مجدد وضعیت دپارتمان‌ها"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden /> بارگذاری مجدد
          </Button>
          <Button
            type="button"
            size="sm"
            className="gap-1.5 h-7 text-[11px]"
            disabled={syncing}
            onClick={() => void runSync("all")}
          >
            {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <RefreshCw className="w-3.5 h-3.5" aria-hidden />}
            سینک هر سه دپارتمان
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {(data?.departments ?? []).map((d) => {
            const busy = d.status === "running";
            const done = d.status === "done";
            const failed = d.status === "failed";
            const listingsDetail = (d.detail as { listings?: { sourceTotal?: number; created?: number; updated?: number; errors?: number } } | null)?.listings ?? null;
            const deepDetail = (d.detail as { deep?: { attempted?: number; enriched?: number; failed?: number; remaining?: number } | null } | null)?.deep ?? null;
            return (
              <div key={d.key} className="rounded-xl border p-3 space-y-2" data-department-card={d.key}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Globe className="w-4 h-4 text-primary shrink-0" aria-hidden />
                    <span className="text-sm font-bold truncate">{d.fa}</span>
                  </div>
                  {busy ? (
                    <Badge variant="outline" className="gap-1 text-[10px] border-blue-300 text-blue-700 bg-blue-50">
                      <Loader2 className="w-3 h-3 animate-spin" aria-hidden /> در حال سینک
                    </Badge>
                  ) : failed ? (
                    <Badge variant="outline" className="gap-1 text-[10px] border-red-300 text-red-700 bg-red-50">خطا</Badge>
                  ) : done ? (
                    <Badge variant="outline" className="gap-1 text-[10px] border-emerald-300 text-emerald-700 bg-emerald-50">همگام</Badge>
                  ) : (
                    <Badge variant="outline" className="gap-1 text-[10px] text-muted-foreground">بدون سینک</Badge>
                  )}
                </div>
                <div className="text-[11px] text-muted-foreground space-y-1" dir="ltr">
                  <p className="truncate font-mono">{d.apiBase}</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-lg bg-muted/50 p-2 text-center">
                    <div className="flex items-center justify-center gap-1 text-[10px] text-muted-foreground">
                      <Home className="w-3 h-3" aria-hidden /> آگهی‌ها (M1)
                    </div>
                    <p className="text-base font-bold tabular-nums">{faNumber(d.rows.listings)}</p>
                  </div>
                  <div className="rounded-lg bg-muted/50 p-2 text-center">
                    <div className="flex items-center justify-center gap-1 text-[10px] text-muted-foreground">
                      <Landmark className="w-3 h-3" aria-hidden /> کارشناسان (M4)
                    </div>
                    <p className="text-base font-bold tabular-nums">{faNumber(d.rows.experts)}</p>
                  </div>
                </div>
                {listingsDetail && (
                  <p className="text-[10px] text-muted-foreground">
                    آخرین سینک منبع: {faNumber(listingsDetail.sourceTotal ?? 0)} آگهی · {faNumber(listingsDetail.created ?? 0)} جدید · {faNumber(listingsDetail.updated ?? 0)} بروزرسانی
                    {deepDetail ? ` · عمق: ${faNumber(deepDetail.enriched ?? 0)}/${faNumber(deepDetail.attempted ?? 0)}` : ""}
                  </p>
                )}
                {d.updatedAt && <p className="text-[10px] text-muted-foreground">زمان آخرین سینک: {faDateTime(d.updatedAt)}</p>}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5 h-7 text-[11px] w-full"
                  disabled={syncing || busy}
                  onClick={() => void runSync(d.key)}
                >
                  {syncing || busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <RefreshCw className="w-3.5 h-3.5" aria-hidden />}
                  سینک {d.fa}
                </Button>
              </div>
            );
          })}
        </div>
      )}

      {/* DIR-OWNER-MOBILE-001 (گام دوم · شاهکار) — کشف زندهٔ موبایل مالک دپارتمان‌ها */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-3" data-owner-discovery-card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserRoundSearch className="w-5 h-5 text-emerald-700" aria-hidden />
            <h3 className="text-sm font-bold text-emerald-900">کشف زندهٔ موبایل مالک (شاهکار DIR-OWNER-MOBILE-001)</h3>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5 h-7 text-[11px]"
            onClick={() => void loadOwnerStatus()}
            aria-label="بارگذاری مجدد پوشش مالک"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden /> پوشش مالک
          </Button>
        </div>

        {/* پوشش زندهٔ «اطلاعات مالک» هر دپارتمان — از ستون‌های واقعی رکورد */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(ownerStatus?.coverage ?? []).map((c) => {
            const pct = c.total > 0 ? Math.round((c.ownerComplete / c.total) * 100) : 0;
            const run = ownerStatus?.runs?.find((r) => r.key === c.key) ?? null;
            return (
              <div key={c.key} className="rounded-lg border bg-card p-2.5 space-y-1" data-owner-coverage={c.key}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">{c.fa}</span>
                  <span className="text-xs font-extrabold tabular-nums text-emerald-700">{faNumber(pct)}٪</span>
                </div>
                <p className="text-[10px] text-muted-foreground">
                  نام + موبایل مالک: {faNumber(c.ownerComplete)} از {faNumber(c.total)} آگهی
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {run?.status === "done" && run?.detail?.recordsNewlyFilled !== undefined
                    ? `آخرین کشف: ${faNumber(run.detail?.recordsNewlyFilled ?? 0)} موبایل تازه · ${faDateTime(run.updatedAt ?? "")}`
                    : run?.status === "failed"
                      ? `آخرین کشف: خطا — ${run.detail?.loginError ?? "اعتبارنامه"}`
                      : "کشف زنده هنوز اجرا نشده — نیازمند اعتبارنامهٔ مدیر دپارتمان"}
                </p>
              </div>
            );
          })}
        </div>

        {/* انتخاب دپارتمان + اعتبارنامه (فقط حافظهٔ فرم — هرگز ذخیره نمی‌شود) */}
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: "kalanshahr", fa: "کلانشهر" },
              { key: "royalmelk", fa: "رویال ملک" },
              { key: "azarmelk", fa: "آذرملک" },
            ].map((d) => (
              <Button
                key={d.key}
                type="button"
                variant={discoveryDept === d.key ? "default" : "outline"}
                size="sm"
                className="h-7 text-[11px]"
                onClick={() => setDiscoveryDept(d.key)}
                aria-pressed={discoveryDept === d.key}
              >
                {d.fa}
              </Button>
            ))}
          </div>
          <p className="text-[10px] text-muted-foreground leading-relaxed">
            {discoveryDept === "azarmelk"
              ? "آذرملک (لهجهٔ v1) مسیر REST ورود ندارد — توکن authorization را از پنل پلتفرم (app.jahatcrm.ir پس از ورود، از هدر درخواست‌های api.azarmelk.com) در فیلد «توکن» بدهید یا در env با MELK_DEPT_AZM_TOKEN قرار دهید."
              : "موبایل + رمز حساب مدیر دپارتمان (یا کد یک‌بارمصرف پیامکی) — ورود از POST /api/v1/user/login خود سامانه؛ رجیستری user/owner/getList عین سامانه موبایل مالک را می‌دهد."}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Input
              dir="ltr"
              inputMode="tel"
              placeholder={discoveryDept === "azarmelk" ? "— (آذرملک با توکن)" : "موبایل مدیر دپارتمان (۰۹…)"}
              value={discoveryDept === "azarmelk" ? "" : credPhone}
              disabled={discoveryDept === "azarmelk"}
              onChange={(e) => setCredPhone(e.target.value)}
              aria-label="موبایل حساب مدیر دپارتمان"
              className="h-8 text-xs"
            />
            <Input
              dir="ltr"
              type="password"
              placeholder={discoveryDept === "azarmelk" ? "توکن authorization از پنل پلتفرم" : "رمز یا کد یک‌بارمصرف"}
              value={discoveryDept === "azarmelk" ? credToken : credPassword || credCode}
              onChange={(e) => (discoveryDept === "azarmelk" ? setCredToken(e.target.value) : setCredPassword(e.target.value))}
              aria-label="رمز/کد/توکن"
              className="h-8 text-xs"
            />
          </div>
          <Button
            type="button"
            size="sm"
            className="gap-1.5 h-8 text-[11px] w-full"
            disabled={discovering}
            onClick={() => void runOwnerDiscovery()}
            data-owner-discovery-run={discoveryDept}
          >
            {discovering ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <Phone className="w-3.5 h-3.5" aria-hidden />}
            کشف زندهٔ موبایل مالک {discoveryDept === "kalanshahr" ? "کلانشهر" : discoveryDept === "royalmelk" ? "رویال ملک" : "آذرملک"}
          </Button>
        </div>

        {/* نتیجهٔ زندهٔ کشف — شواهد عین منبع (قانون ۱۶) */}
        {discoveryStages && discoveryStages.length > 0 && (
          <div className="rounded-lg border bg-card p-2.5 space-y-1.5" data-owner-discovery-result>
            {discoveryStages.map((s) => (
              <div key={s.department} className="space-y-1">
                {s.ran ? (
                  <>
                    <p className="text-[11px] font-bold text-emerald-800">
                      {s.departmentFa}: {faNumber(s.ownersWithMobile)} مالکِ دارای موبایل در منبع · {faNumber(s.estatesMatched)} آگهی منطبق · {faNumber(s.recordsNewlyFilled)} موبایل مالک تازه · {faNumber(s.recordsUnchanged)} بی‌تغییر ({faNumber(s.durationMs / 1000)} ثانیه)
                    </p>
                    {s.sample.length > 0 && (
                      <div className="max-h-36 overflow-y-auto rounded border bg-muted/30 p-1.5 text-[10px] leading-5" dir="rtl">
                        {s.sample.map((x) => (
                          <p key={x.propertyCode} className="truncate">
                            <span className="font-mono">{x.propertyCode}</span> — {x.ownerName ?? "—"} · <span dir="ltr" className="font-mono">{x.ownerMobile ?? "—"}</span>
                          </p>
                        ))}
                      </div>
                    )}
                    {s.errors.length > 0 && <p className="text-[10px] text-red-700">{faNumber(s.errors.length)} خطای جزئی — دفعهٔ بعد دوباره تلاش می‌شود.</p>}
                  </>
                ) : (
                  <p className="text-[11px] text-amber-800">
                    {s.departmentFa}: {s.loginError ?? s.reason ?? "کشف اجرا نشد — اعتبارنامه لازم است."}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 flex items-start gap-2">
        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden />
        <p className="text-[11px] leading-relaxed text-amber-900">
          درخواست‌ها (M2) و معاملات (M3) این دپارتمان‌ها اندپوینت عمومی ندارند — استخراجشان نیازمند
          اعتبارنامهٔ حساب مدیر هر دپارتمان است (X-Site-Token / Bearer). موبایل مالک (M1) همین بالا با
          «کشف زنده» استخراج می‌شود — رجیستری user/owner/getList عین سامانه. رلهٔ ترموکس لازم نیست —
          هر سه API روی اینترنت عمومی مستقیماً در دسترس‌اند (گام پنجم/ب دستور مالک).
        </p>
      </div>
    </div>
  );
}
