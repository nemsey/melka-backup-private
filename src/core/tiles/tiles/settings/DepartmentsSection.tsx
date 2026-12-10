"use client";

/**
 * بخش «دپارتمان‌های املاک (کلانشهر · رویال‌ملک · آذرملک)» در تنظیمات عمومی — PN-087 + PN-084
 * ---------------------------------------------------------------------------
 * دستور مالک ۱۴۰۵/۰۹/۲۱ (گام ششم): سه چراغ اتصال دپارتمان‌ها در نوار نشانگرها از
 * همین بخش تغذیه می‌شوند (/api/indicators)؛ این بخش مرکز عملیات سینک دپارتمان‌هاست:
 *   · وضعیت اتصال API هر دپارتمان + شمار رکورد M1 (آگهی) و M4 (کارشناسان)
 *   · آخرین سینک (SyncJobState «dept-<key>») + اجرای دستی سینک
 *   · PN-084 (دستور ۱): خزانهٔ اعتبارنامهٔ دپارتمان‌ها — جدول DepartmentCredential با
 *     رمزنگاری AES-256-GCM؛ فرم تنظیمات فقط نمای ماسک‌شده می‌بیند (راز هرگز بیرون
 *     نمی‌آید)؛ پشتیبان env (MELK_DEPT_{KSH,RML,AZM}_{PHONE,PASSWORD,CODE,TOKEN}).
 *   · PN-084 (دستور ۴): Worker استخراج اطلاعات مالک — اجرای پس‌زمینهٔ مستقل (قانون ۹ —
 *     صفر-قطعی سرور) با اعتبارنامهٔ خزانه؛ بی‌اعتبارنامه = وضعیت صادقانهٔ «auth_required»
 *     (قانون ۱۶ — عدد جعل نمی‌شود)؛ ۴۰۱/۴۰۳ → مارک auth_failed روی خزانه + هشدار (قانون ۱۸).
 *   · M2 (درخواست) و M3 (معاملات): اندپوینت عمومی ندارند — با اعتبارنامهٔ حساب مدیر
 *     هر دپارتمان فعال می‌شوند.
 * رلهٔ ترموکس لازم نیست (گام پنجم/ب): هر سه API روی اینترنت عمومی در دسترس‌اند.
 * (کارت «کشف زندهٔ موبایل مالک DIR-OWNER-MOBILE-001» به دستور مالک ۱۴۰۵/۰۹/۲۳ حذف فراکامل شد.)
 */

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Loader2, RotateCcw, Building2, Globe, RefreshCw, Landmark, Home, Info, ShieldCheck, Trash2, Play, ClipboardList } from "lucide-react";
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
  rows: { listings: number; experts: number; requests: number };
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

/** پوشش «اطلاعات مالک» هر دپارتمان — کارت Worker استخراج (PN-084 «دستور ۴») از همین شکل تغذیه می‌شود */
interface OwnerCoverageRow {
  key: string;
  fa: string;
  total: number;
  ownerComplete: number;
  ownerMobileOnly: number;
}

/** PN-084 («دستور ۱») — نمای ماسک‌شدهٔ اعتبارنامهٔ خزانه (بدون هیچ راز) */
interface DepartmentCredentialViewRow {
  key: string;
  fa: string;
  dialect: string;
  configured: boolean;
  username: string | null;
  secretKind: string | null;
  secretMask: string | null;
  loginMode: string | null;
  lastStatus: string | null;
  lastError: string | null;
  lastLoginAt: string | null;
  updatedAt: string | null;
}

interface CredentialsResponse {
  ok: boolean;
  credentials: DepartmentCredentialViewRow[];
}

/** PN-084 («دستور ۴») — وضعیت Worker استخراج مالک (SyncJobState dept-extract-*) */
interface OwnerExtractionRunRow {
  key: string;
  fa: string;
  status: string | null;
  updatedAt: string | null;
  detail: {
    ran?: boolean;
    reason?: string;
    stage?: string;
    error?: string | null;
    loginMode?: string | null;
    credentialSource?: string | null;
    ownersAtSource?: number;
    ownersWithMobile?: number;
    distinctOwners?: number;
    estatesMatched?: number;
    recordsUpdated?: number;
    recordsNewlyFilled?: number;
    pagesCrawled?: number;
    at?: string;
  } | null;
}

/** DIR-M2-REQ-EXTRACT-001 (رابعاً · شاهکار) — پوشش متقاضی/مناطق + وضعیت Worker کشف درخواست‌ها */
interface RequesterCoverageRow {
  key: string;
  fa: string;
  total: number;
  requesterComplete: number;
  areasComplete: number;
}

interface RequestExtractionRunRow {
  key: string;
  fa: string;
  status: string | null;
  updatedAt: string | null;
  detail: {
    ran?: boolean;
    reason?: string;
    stage?: string;
    conclusion?: string;
    discoveredPath?: string | null;
    requestsAtSource?: number;
    requestsWithRequester?: number;
    distinctRequesters?: number;
    recordsCreated?: number;
    recordsUpdated?: number;
    pagesCrawled?: number;
    at?: string;
  } | null;
}

interface RequestExtractionStatusResponse {
  ok: boolean;
  coverage: RequesterCoverageRow[];
  runs: RequestExtractionRunRow[];
}

interface OwnerExtractionStatusResponse {
  ok: boolean;
  coverage: OwnerCoverageRow[];
  runs: OwnerExtractionRunRow[];
}

const DEPT_OPTIONS: Array<{ key: string; fa: string }> = [
  { key: "kalanshahr", fa: "کلانشهر" },
  { key: "royalmelk", fa: "رویال ملک" },
  { key: "azarmelk", fa: "آذرملک" },
];

export function DepartmentsSection() {
  const { toast } = useToast();
  const [data, setData] = useState<DepartmentsStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  // PN-084 («دستور ۱») — خزانهٔ اعتبارنامه (AES-256-GCM)
  const [credViews, setCredViews] = useState<DepartmentCredentialViewRow[] | null>(null);
  const [vaultDept, setVaultDept] = useState("kalanshahr");
  const [vaultUsername, setVaultUsername] = useState("");
  const [vaultPassword, setVaultPassword] = useState("");
  const [vaultToken, setVaultToken] = useState("");
  const [vaultSaving, setVaultSaving] = useState(false);

  // PN-084 («دستور ۴») — Worker استخراج اطلاعات مالک
  const [extractStatus, setExtractStatus] = useState<OwnerExtractionStatusResponse | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractDept, setExtractDept] = useState("all");

  // DIR-M2-REQ-EXTRACT-001 (رابعاً · شاهکار) — Worker کشف زندهٔ درخواست‌های دپارتمان‌ها
  const [reqExtractStatus, setReqExtractStatus] = useState<RequestExtractionStatusResponse | null>(null);
  const [reqExtracting, setReqExtracting] = useState(false);
  const [reqExtractDept, setReqExtractDept] = useState("all");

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

  /** PN-084 («دستور ۱/۴») — بارگذاری خزانهٔ ماسک‌شده + وضعیت Worker استخراج */
  const loadVault = useCallback(async () => {
    try {
      const res = await api<CredentialsResponse>("/api/crm/departments/credentials");
      setCredViews(res.credentials ?? []);
    } catch {
      // بی‌صدا — کارت خزانه حالت تهی صادقانه نشان می‌دهد
    }
  }, []);

  const loadExtraction = useCallback(async () => {
    try {
      const res = await api<OwnerExtractionStatusResponse>("/api/crm/departments/owner-extraction");
      setExtractStatus(res);
    } catch {
      // بی‌صدا — کارت Worker پوشش صادقانهٔ تهی نشان می‌دهد
    }
  }, []);

  /** DIR-M2-REQ-EXTRACT-001 — بارگذاری وضعیت Worker کشف درخواست‌ها (dept-req-*) */
  const loadRequestExtraction = useCallback(async () => {
    try {
      const res = await api<RequestExtractionStatusResponse>("/api/crm/departments/request-extraction");
      setReqExtractStatus(res);
    } catch {
      // بی‌صدا — کارت Worker کشف درخواست‌ها پوشش صادقانهٔ تهی نشان می‌دهد
    }
  }, []);

  useEffect(() => {
    void load();
    void loadVault();
    void loadExtraction();
    void loadRequestExtraction();
  }, [load, loadVault, loadExtraction, loadRequestExtraction]);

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

  /** PN-084 («دستور ۱») — ذخیرهٔ امن اعتبارنامه در خزانهٔ AES-256-GCM:
   *  راز فقط رمزنگاری‌شده در جدول DepartmentCredential می‌نشیند و هرگز در UI بازنمی‌گردد. */
  const saveVault = useCallback(async () => {
    setVaultSaving(true);
    try {
      const body =
        vaultDept === "azarmelk"
          ? { department: vaultDept, token: vaultToken.trim() }
          : { department: vaultDept, username: vaultUsername.trim(), password: vaultPassword };
      const res = await api<{ ok: boolean; credential: DepartmentCredentialViewRow | null }>("/api/crm/departments/credentials", {
        method: "POST",
        body,
      });
      const c = res.credential;
      toast({
        title: c?.configured ? `اعتبارنامهٔ ${c.fa} در خزانه ذخیره شد` : "ذخیره انجام نشد",
        description: c?.configured
          ? `راز ${c.secretKind === "token" ? "توکن" : "رمز"} با AES-256-GCM رمزنگاری شد (${c.secretMask ?? "—"}) — Worker استخراج آمادهٔ استفادهٔ آن است.`
          : "ورودی را بازبینی کنید (موبایل ۰۹… + رمز برای کلانشهر/رویال‌ملک؛ توکن برای آذرملک).",
      });
      setVaultPassword("");
      setVaultToken("");
      await loadVault();
    } catch (e) {
      toast({ title: "خطا در ذخیرهٔ اعتبارنامه", description: e instanceof Error ? e.message : "خطای نامشخص", variant: "destructive" });
    } finally {
      setVaultSaving(false);
    }
  }, [toast, vaultDept, vaultUsername, vaultPassword, vaultToken, loadVault]);

  const removeVault = useCallback(
    async (deptKey: string) => {
      try {
        await api<{ ok: boolean }>("/api/crm/departments/credentials", {
          method: "DELETE",
          body: { department: deptKey },
        });
        toast({ title: "اعتبارنامه از خزانه حذف شد", description: "Worker استخراج تا ذخیرهٔ تازه، auth_required صادقانه گزارش می‌کند." });
        await loadVault();
      } catch (e) {
        toast({ title: "خطا در حذف اعتبارنامه", description: e instanceof Error ? e.message : "خطای نامشخص", variant: "destructive" });
      }
    },
    [toast, loadVault],
  );

  /** PN-084 («دستور ۴») — اجرای Worker استخراج در فرآیند مستقل (قانون ۹ — صفر-قطعی):
   *  POST روت owner-extraction اسکریپت مستقل bun را spawn می‌کند؛ اعتبارنامه از خزانه/env. */
  const runExtraction = useCallback(async () => {
    setExtracting(true);
    try {
      const res = await api<{ ok: boolean; started: boolean; message: string }>("/api/crm/departments/owner-extraction", {
        method: "POST",
        body: { department: extractDept },
      });
      toast({ title: "Worker استخراج آغاز شد", description: res.message ?? "پیشرفت از وضعیت کار (dept-extract-*) دنبال می‌شود." });
      // تازه‌سازی وضعیت پس از چند ثانیه — Worker در فرآیند جداگانه می‌نویسد
      setTimeout(() => void loadExtraction(), 4_000);
      setTimeout(() => void loadExtraction(), 15_000);
      setTimeout(() => void loadExtraction(), 40_000);
    } catch (e) {
      toast({ title: "خطا در آغاز Worker استخراج", description: e instanceof Error ? e.message : "خطای نامشخص", variant: "destructive" });
    } finally {
      setExtracting(false);
    }
  }, [toast, extractDept, loadExtraction]);

  /** DIR-M2-REQ-EXTRACT-001 (رابعاً · شاهکار) — اجرای Worker کشف زندهٔ درخواست‌های
   *  دپارتمان‌ها در فرآیند مستقل (قانون ۹): POST روت request-extraction اسکریپت
   *  مستقل bun را spawn می‌کند؛ اعتبارنامه از خزانه/env. */
  const runRequestExtraction = useCallback(async () => {
    setReqExtracting(true);
    try {
      const res = await api<{ ok: boolean; pid?: number; message: string }>("/api/crm/departments/request-extraction", {
        method: "POST",
        body: { department: reqExtractDept },
      });
      toast({ title: "Worker کشف زندهٔ درخواست‌ها آغاز شد", description: res.message ?? "پیشرفت از وضعیت کار (dept-req-*) دنبال می‌شود." });
      setTimeout(() => void loadRequestExtraction(), 4_000);
      setTimeout(() => void loadRequestExtraction(), 15_000);
      setTimeout(() => void loadRequestExtraction(), 40_000);
    } catch (e) {
      toast({ title: "خطا در آغاز Worker کشف درخواست‌ها", description: e instanceof Error ? e.message : "خطای نامشخص", variant: "destructive" });
    } finally {
      setReqExtracting(false);
    }
  }, [toast, reqExtractDept, loadRequestExtraction]);

  const vaultDeptFa = DEPT_OPTIONS.find((d) => d.key === vaultDept)?.fa ?? "—";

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
                <div className="grid grid-cols-3 gap-2">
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
                  {/* DIR-M2-REQ-EXTRACT-001 — درخواست‌های استخراج‌شدهٔ دپارتمان (کاشی M2) */}
                  <div className="rounded-lg bg-muted/50 p-2 text-center">
                    <div className="flex items-center justify-center gap-1 text-[10px] text-muted-foreground">
                      <ClipboardList className="w-3 h-3" aria-hidden /> درخواست‌ها (M2)
                    </div>
                    <p className="text-base font-bold tabular-nums">{faNumber(d.rows.requests ?? 0)}</p>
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

      {/* PN-084 («دستور ۱») — خزانهٔ اعتبارنامهٔ دپارتمان‌ها (AES-256-GCM) */}
      <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-3" data-department-vault-card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-700" aria-hidden />
            <h3 className="text-sm font-bold text-emerald-900">اعتبارنامهٔ دپارتمان‌ها (خزانهٔ رمزنگاری‌شده AES-256)</h3>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5 h-7 text-[11px]"
            onClick={() => void loadVault()}
            aria-label="بارگذاری مجدد وضعیت خزانه"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden /> خزانه
          </Button>
        </div>

        {/* وضعیت هر دپارتمان در خزانه — نمای ماسک‌شده (راز کامل هرگز بیرون نمی‌آید) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(credViews ?? []).map((c) => (
            <div key={c.key} className="rounded-lg border bg-card p-2.5 space-y-1" data-vault-row={c.key}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold">{c.fa}</span>
                {c.configured ? (
                  <Badge variant="outline" className="text-[10px] border-emerald-300 text-emerald-700 bg-emerald-50">فعال</Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] text-muted-foreground">تهی</Badge>
                )}
              </div>
              <p className="text-[10px] text-muted-foreground truncate" dir="ltr">{c.username ?? "—"}</p>
              {c.configured && (
                <p className="text-[10px] text-muted-foreground">
                  راز: <span dir="ltr" className="font-mono">{c.secretMask ?? "—"}</span> ({c.secretKind === "token" ? "توکن" : c.secretKind === "otp" ? "کد یک‌بارمصرف" : "رمز"})
                </p>
              )}
              {c.configured && c.lastLoginAt && <p className="text-[10px] text-muted-foreground">آخرین احراز موفق: {faDateTime(c.lastLoginAt)}</p>}
              {c.lastStatus === "auth_failed" && (
                <p className="text-[10px] text-red-700 leading-relaxed" data-vault-auth-warning>
                  خطای احراز ۴۰۱/۴۰۳ (قانون ۱۸): {c.lastError ?? "اعتبارنامه پذیرفته نشد"} — راز تازه را در همین فرم ذخیره کنید تا Worker دوباره بکوشد.
                </p>
              )}
              {c.configured && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 text-[10px] gap-1 text-red-700 hover:text-red-800"
                  onClick={() => void removeVault(c.key)}
                  aria-label={`حذف اعتبارنامهٔ ${c.fa} از خزانه`}
                >
                  <Trash2 className="w-3 h-3" aria-hidden /> حذف از خزانه
                </Button>
              )}
            </div>
          ))}
        </div>

        {/* فرم ذخیرهٔ امن — راز فقط با AES-256-GCM می‌نشیند (پشتیبان env: MELK_DEPT_*) */}
        <div className="space-y-2" data-vault-form>
          <div className="flex flex-wrap gap-1.5">
            {DEPT_OPTIONS.map((d) => (
              <Button
                key={d.key}
                type="button"
                variant={vaultDept === d.key ? "default" : "outline"}
                size="sm"
                className="h-7 text-[11px]"
                onClick={() => setVaultDept(d.key)}
                aria-pressed={vaultDept === d.key}
              >
                {d.fa}
              </Button>
            ))}
          </div>
          <p className="text-[10px] text-muted-foreground leading-relaxed">
            {vaultDept === "azarmelk"
              ? "آذرملک (لهجهٔ v1) مسیر REST ورود ندارد — توکن authorization را از پنل پلتفرم (app.jahatcrm.ir پس از ورود، از هدر درخواست‌های api.azarmelk.com) در فیلد توکن ذخیره کنید (یا env MELK_DEPT_AZM_TOKEN)."
              : "موبایل + رمز حساب مدیر دپارتمان (یا کد یک‌بارمصرف پیامکی) — ورود از POST /api/v1/user/login خود سامانه؛ رجیستری user/owner/getList عین سامانه موبایل مالک را می‌دهد. پشتیبان env: MELK_DEPT_KSH_* / MELK_DEPT_RML_*."}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Input
              dir="ltr"
              inputMode="tel"
              placeholder={vaultDept === "azarmelk" ? "— (آذرملک با توکن)" : "موبایل حساب مدیر دپارتمان (۰۹…)"}
              value={vaultDept === "azarmelk" ? "" : vaultUsername}
              disabled={vaultDept === "azarmelk"}
              onChange={(e) => setVaultUsername(e.target.value)}
              aria-label="موبایل حساب مدیر دپارتمان"
              className="h-8 text-xs"
            />
            <Input
              dir="ltr"
              type="password"
              placeholder={vaultDept === "azarmelk" ? "توکن authorization از پنل پلتفرم" : "رمز عبور حساب مدیر"}
              value={vaultDept === "azarmelk" ? vaultToken : vaultPassword}
              onChange={(e) => (vaultDept === "azarmelk" ? setVaultToken(e.target.value) : setVaultPassword(e.target.value))}
              aria-label="رمز عبور یا توکن"
              className="h-8 text-xs"
            />
          </div>
          <Button
            type="button"
            size="sm"
            className="gap-1.5 h-8 text-[11px] w-full"
            disabled={vaultSaving}
            onClick={() => void saveVault()}
            data-vault-save={vaultDept}
          >
            {vaultSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <ShieldCheck className="w-3.5 h-3.5" aria-hidden />}
            ذخیرهٔ امن در خزانه — {vaultDeptFa} (AES-256-GCM)
          </Button>
        </div>
      </div>

      {/* PN-084 («دستور ۴») — Worker استخراج اطلاعات مالک (قانون ۹ — پس‌زمینهٔ مستقل) */}
      <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-3 space-y-3" data-owner-extraction-card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Play className="w-5 h-5 text-sky-700" aria-hidden />
            <h3 className="text-sm font-bold text-sky-900">Worker استخراج اطلاعات مالک (پس‌زمینهٔ مستقل — قانون ۹)</h3>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5 h-7 text-[11px]"
            onClick={() => void loadExtraction()}
            aria-label="بارگذاری مجدد وضعیت Worker استخراج"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden /> وضعیت
          </Button>
        </div>

        {/* پوشش زندهٔ «اطلاعات مالک» هر دپارتمان — از ستون‌های واقعی رکورد + آخرین Worker */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(extractStatus?.coverage ?? []).map((c) => {
            const pct = c.total > 0 ? Math.round((c.ownerComplete / c.total) * 100) : 0;
            const run = extractStatus?.runs?.find((r) => r.key === c.key) ?? null;
            return (
              <div key={c.key} className="rounded-lg border bg-card p-2.5 space-y-1" data-owner-coverage={c.key}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">{c.fa}</span>
                  <span className="text-xs font-extrabold tabular-nums text-sky-700">{faNumber(pct)}٪</span>
                </div>
                <p className="text-[10px] text-muted-foreground">
                  نام + موبایل مالک: {faNumber(c.ownerComplete)} از {faNumber(c.total)} آگهی
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {run?.status === "done" && run?.detail?.recordsNewlyFilled !== undefined
                    ? `آخرین Worker: ${faNumber(run.detail?.recordsNewlyFilled ?? 0)} موبایل تازه · ${faNumber(run.detail?.distinctOwners ?? 0)} مالک متمایز · ${faDateTime(run.updatedAt ?? "")}`
                    : run?.status === "failed" || run?.detail?.stage === "login"
                      ? `آخرین Worker: ${run?.detail?.reason === "auth_failed" ? "خطای احراز" : "auth_required"} — ${run?.detail?.error ?? "اعتبارنامه لازم است"}`
                      : "Worker استخراج هنوز اجرا نشده — نیازمند اعتبارنامهٔ خزانه"}
                </p>
              </div>
            );
          })}
        </div>

        {/* انتخاب دپارتمان + اجرای Worker مستقل (spawn bun · detached — قانون ۹) */}
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {[{ key: "all", fa: "هر سه دپارتمان" }, ...DEPT_OPTIONS].map((d) => (
              <Button
                key={d.key}
                type="button"
                variant={extractDept === d.key ? "default" : "outline"}
                size="sm"
                className="h-7 text-[11px]"
                onClick={() => setExtractDept(d.key)}
                aria-pressed={extractDept === d.key}
              >
                {d.fa}
              </Button>
            ))}
          </div>
          <Button
            type="button"
            size="sm"
            className="gap-1.5 h-8 text-[11px] w-full"
            disabled={extracting}
            onClick={() => void runExtraction()}
            data-owner-extraction-run={extractDept}
          >
            {extracting ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <Play className="w-3.5 h-3.5" aria-hidden />}
            اجرای Worker استخراج {extractDept === "all" ? "هر سه دپارتمان" : DEPT_OPTIONS.find((d) => d.key === extractDept)?.fa ?? ""}
          </Button>
          <p className="text-[10px] text-muted-foreground leading-relaxed">
            اعتبارنامه از خزانهٔ بالا (یا env MELK_DEPT_*) خوانده می‌شود؛ بی‌اعتبارنامه = وضعیت صادقانهٔ «auth_required»
            (قانون ۱۶ — عدد جعل نمی‌شود). Worker در فرآیند مستقل اجرا می‌شود (قانون ۹ — صفر-قطعی سرور) و با تأخیر
            انسانی ۱–۳ ثانیه میان هر صفحهٔ رجیستری پیش می‌رود (قانون ۱۳).
          </p>
        </div>
      </div>

      {/* DIR-M2-REQ-EXTRACT-001 (رابعاً · «شاهکار هوش مصنوعی») — Worker کشف زندهٔ
          درخواست‌های دپارتمان‌های سه‌گانه: ستون متقاضی (نام + شماره تماس) */}
      <div className="rounded-xl border border-violet-200 bg-violet-50/40 p-3 space-y-3" data-request-extraction-card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Play className="w-5 h-5 text-violet-700" aria-hidden />
            <h3 className="text-sm font-bold text-violet-900">Worker کشف زندهٔ درخواست‌های دپارتمان‌ها (شاهکار — ستون متقاضی)</h3>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5 h-7 text-[11px]"
            onClick={() => void loadRequestExtraction()}
            aria-label="بارگذاری مجدد وضعیت Worker کشف درخواست‌ها"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden /> وضعیت
          </Button>
        </div>

        {/* پوشش زندهٔ «ستون متقاضی و مناطق» هر دپارتمان — از ستون‌های واقعی رکورد + آخرین Worker */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(reqExtractStatus?.coverage ?? []).map((c) => {
            const run = reqExtractStatus?.runs?.find((r) => r.key === c.key) ?? null;
            const d = run?.detail;
            return (
              <div key={c.key} className="rounded-lg border bg-card p-2.5 space-y-1" data-requester-coverage={c.key}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">{c.fa}</span>
                  <span className="text-[10px] text-muted-foreground">{faNumber(c.total)} درخواست</span>
                </div>
                <p className="text-[10px] text-muted-foreground">
                  متقاضی کامل (نام + موبایل): {faNumber(c.requesterComplete)} · مناطق: {faNumber(c.areasComplete)}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {run?.status === "done" && d?.recordsCreated !== undefined
                    ? `آخرین Worker: ${faNumber(d?.requestsAtSource ?? 0)} درخواست منبع · ${faNumber(d?.requestsWithRequester ?? 0)} با متقاضی · ${faNumber(d?.distinctRequesters ?? 0)} متقاضی متمایز`
                    : d?.reason === "endpoint_not_found"
                      ? `آخرین Worker: اندپوینت رجیستری درخواست در لهجهٔ v2 عمومی نیست — پشت پنل/احراز است${d?.conclusion ? ` — ${d.conclusion.slice(0, 90)}` : ""}`
                      : d?.reason === "auth_failed" || d?.reason === "auth_required"
                        ? `آخرین Worker: ${d?.reason === "auth_failed" ? "خطای احراز" : "auth_required"} — اعتبارنامهٔ خزانه لازم است`
                        : "Worker کشف درخواست‌ها هنوز اجرا نشده — نیازمند اعتبارنامهٔ خزانه"}
                </p>
              </div>
            );
          })}
        </div>

        {/* انتخاب دپارتمان + اجرای Worker مستقل (spawn bun · detached — قانون ۹) */}
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {[{ key: "all", fa: "هر سه دپارتمان" }, ...DEPT_OPTIONS].map((d) => (
              <Button
                key={d.key}
                type="button"
                variant={reqExtractDept === d.key ? "default" : "outline"}
                size="sm"
                className="h-7 text-[11px]"
                onClick={() => setReqExtractDept(d.key)}
                aria-pressed={reqExtractDept === d.key}
              >
                {d.fa}
              </Button>
            ))}
          </div>
          <Button
            type="button"
            size="sm"
            className="gap-1.5 h-8 text-[11px] w-full"
            disabled={reqExtracting}
            onClick={() => void runRequestExtraction()}
            data-request-extraction-run={reqExtractDept}
          >
            {reqExtracting ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <Play className="w-3.5 h-3.5" aria-hidden />}
            اجرای Worker کشف زندهٔ درخواست‌ها — {reqExtractDept === "all" ? "هر سه دپارتمان" : DEPT_OPTIONS.find((d) => d.key === reqExtractDept)?.fa ?? ""}
          </Button>
          <p className="text-[10px] text-muted-foreground leading-relaxed">
            شواهد زندهٔ ۲۰۲۶-۱۲-۱۰: آذرملک رجیستری درخواست‌هایش را در
            <span dir="ltr" className="font-mono"> admin/estate/getRequestList </span> با هدر authorization می‌دهد (مسیر موجود —
            ۴۰۰ بدون هدر، ۴۰۱ با توکن نامعتبر)؛ کلانشهر/رویال‌ملک پس از ورود JWT مسیر رجیستری را زنده پروب می‌کنند
            و درخواست‌ها با ستون متقاضی (نام + شماره تماس درخواست‌دهنده) در کاشی M2 می‌نشینند. بی‌اعتبارنامه =
            صادقانه «auth_required» (قانون ۱۶)؛ Worker مستقل با تأخیر انسانی ۱–۳ث (قوانین ۹/۱۳).
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 flex items-start gap-2">
        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden />
        <p className="text-[11px] leading-relaxed text-amber-900">
          معاملات (M3) این دپارتمان‌ها اندپوینتی ندارند — نیازمند اعتبارنامهٔ حساب مدیر (خزانهٔ بالا) است. درخواست‌ها
          (M2) با Worker کشف زندهٔ بالا استخراج می‌شوند (آذرملک: admin/estate/getRequestList موجود؛ کلانشهر/رویال‌ملک:
          کشف پس از ورود). موبایل مالک (M1) با Worker استخراج مالک تکمیل می‌شود — پیش از آن صادقانه تهی است
          (هرگز موبایل کارشناس جا زده نمی‌شود). رلهٔ ترموکس لازم نیست — هر سه API روی اینترنت عمومی مستقیماً
          در دسترس‌اند (گام پنجم/ب دستور مالک).
        </p>
      </div>
    </div>
  );
}
