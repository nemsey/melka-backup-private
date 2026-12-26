"use client";

/**
 * بخش «حساب مالک» — نخستین بخش تنظیمات (DIR-TOKEN-EXTRACT-001 · نکتهٔ ۱ حکم)
 * ---------------------------------------------------------------------------
 * DIR-OWNER-ACCOUNT-RENAME-2026-12-26 (گام پنجم مالک — ثانیاً):
 * نام بخش از «توکن سامانه‌ها» به «حساب مالک» تغییر یافت و این تغییر در کلیهٔ
 * بخش‌ها و اسناد ملکا اعمال شد (UI · پیام‌های راهنما · اسناد چارتر).
 * اتصال حساب شخصی مالک به پنج سامانه از همین تنظیمات:
 *   · ARM ملک تبریز  ← «کدپرسنلی + کدپیامکی» (روت /api/arm/connection — الگوی async رله)
 *   · PM ملک تبریز   ← «کدپرسنلی + کدپیامکی» (روت /api/pm/connection)
 *   · کلانشهر (KSH)  ← «موبایل + کدپیامکی» (/api/settings/system-tokens)
 *   · رویال‌ملک (RLM) ← «موبایل + کدپیامکی» (همان روت)
 *   · آذرملک (AZM)   ← «موبایل + کدپیامکی» (همان روت)
 *
 * پس از اتصال موفق، استخراج «اطلاعات مالک» (فهرست آگهی) و «اطلاعات درخواست»
 * (فهرست درخواست) همان دپارتمان در پس‌زمینه خودکار آغاز می‌شود (worker خاموش)
 * و زنجیرهٔ تمدید خودکار (refreshToken) سشن را تا ~۳۰ روز زنده نگه می‌دارد.
 *
 * صداقت (قانون ۱۶): وضعیت هر کارت عین خزانهٔ سرور است — متصل/منقضی/نیاز به اشتراک/
 * در انتظار اتصال؛ هیچ عدد/وضعیتی جعل نمی‌شود.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { KeyRound, Loader2, RefreshCw, RotateCcw, Landmark, Send, ShieldCheck, Wifi, WifiOff, AlertTriangle, Clock3 } from "lucide-react";
import { api, ApiClientError } from "@/lib/client/api";
import { pollRelayJob, type AsyncJobResponse } from "@/lib/client/relay-job";
import { faDateTime, faNumber } from "@/lib/format";

/* ─────────────────────────── تایپ‌ها ─────────────────────────── */

interface JahatStatus {
  key: string;
  fa: string;
  state: "connected" | "expired" | "disconnected";
  hasRefreshToken: boolean;
  horizonIso: string | null;
  obtainedAtIso: string | null;
  via: string | null;
  discovery: { state: string | null; detail: string | null; updatedAt: string | null };
}

interface TabrizStatus {
  arm: { connected: boolean; hasRefresh: boolean };
  pm: { status: string; hasToken: boolean; personnelCode: string | null };
  motherSession: { present: boolean; active: boolean; via: string | null; obtainedAt: string | null } | null;
  discovery: { state: string | null; detail: string | null; updatedAt: string | null };
}

interface TokensStatusResponse {
  ok: boolean;
  jahat: JahatStatus[];
  tabriz: TabrizStatus;
  /** DIR-MKT-EXPAND-002 · گام سوم — وضعیت ملکتون (MKT) */
  melketun: MktStatus | null;
  /** DIR-ASH-SENSITIVE-EXTRACT-001 — وضعیت آشیانه (ASH · شاهکار M1 مالک/آدرس + M2 متقاضی) */
  ashyaneh: AshStatus | null;
}

/* ────────────────────── وضعیت‌های فارسی (صداقت) ────────────────────── */

const DISCOVERY_STATE_FA: Record<string, string> = {
  ok: "استخراج موفق",
  auth_required: "در انتظار اتصال/اتصال مجدد",
  auth_failed: "اعتبارنامهٔ ردشده",
  endpoint_not_found: "اندپوینت منبع یافت نشد",
  no_data: "منبع دادهٔ جدید نداشت",
  headless_unavailable: "مرورگر ایزوله در دسترس نیست",
  subscription_required: "نیاز به تمدید اشتراک سامانه",
  role_limited: "سطح حساب (کاربر عادی) برای رجیستری مالک/درخواست کافی نیست — حساب مشاور لازم است",
  network: "سامانه از این سرور در دسترس نیست (مسیر شبکه)",
};

/**
 * وضعیت صادقانهٔ کارت = وضعیت خودِ توکن (خزانه) — نه قضاوت استخراج:
 * گام اول DIR-USER-SCOPE-EXTRACTION: اگر آخرین استخراجِ بعد از اتصال با «ردِ
 * توکن» (401/400) شکست خورده باشد، توکن مرده است → «منقضی» (اتصال مجدد).
 * اما «نقش‌محدود» (403) یعنی توکن معتبر است و فقط رجیستری مشاورخواه است —
 * کارت متصل می‌ماند و دلیل، صادقانه در سطر استخراج می‌آید (قانون ۱۶).
 */
function effectiveState(status?: JahatStatus): "connected" | "expired" | "disconnected" {
  if (!status) return "disconnected";
  if (status.state === "disconnected") return "disconnected";
  const d = status.discovery;
  const tokenRejected = d?.state === "auth_required" || d?.state === "auth_failed";
  const discoveryAfterConnect = Boolean(
    d?.updatedAt && status.obtainedAtIso && new Date(d.updatedAt).getTime() >= new Date(status.obtainedAtIso).getTime() - 60_000,
  );
  if (tokenRejected && discoveryAfterConnect) return "expired";
  return status.state;
}

function badgeFor(state: "connected" | "expired" | "disconnected") {
  if (state === "connected") {
    return <Badge className="bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 border-emerald-600/30 gap-1"><ShieldCheck className="w-3 h-3" aria-hidden />متصل</Badge>;
  }
  if (state === "expired") {
    return <Badge className="bg-amber-600/15 text-amber-700 dark:text-amber-400 border-amber-600/30 gap-1"><Clock3 className="w-3 h-3" aria-hidden />منقضی — اتصال مجدد</Badge>;
  }
  return <Badge variant="outline" className="gap-1 text-muted-foreground"><WifiOff className="w-3 h-3" aria-hidden />متصل نیست</Badge>;
}

/* ─────────────────────────── کارت سامانهٔ جهات (KSH/RLM/AZM) ─────────────────────────── */

function JahatSystemCard({
  system,
  status,
  onConnected,
}: {
  system: { key: "kalanshahr" | "royalmelk" | "azarmelk"; fa: string; hint: string };
  status?: JahatStatus;
  onConnected: () => void;
}) {
  /**
   * DIR-OWNER-ACCOUNT-RENAME-2026-12-26 (گام پنجم مالک — ثانیاً) — موبایل مالک
   * به صورت پیش‌فرض در دپارتمان‌های AZM/KSH/RLM پر می‌شود تا هر دفع نیاز به
   * تایپ شمارهٔ موبایل مالک نباشد (۰۹۱۴۸۴۱۲۵۸۳). قابل ویرایش است.
   */
  const [phone, setPhone] = useState("09148412583");
  const [code, setCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState<"" | "otp" | "verify" | "reset">("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  /**
   * کلید ریست مالک (گام اول DIR-USER-SCOPE-EXTRACTION): «در صورت تمایل نسبت به
   * ثبت مجدد آن اقدام کند» — سشن خزانه با فرمان صریح مالک پاک می‌شود و کارت
   * صادقانه به «متصل نیست» برمی‌گردد؛ ثبت مجدد با همان «موبایل + کد پیامکی».
   */
  const resetConnection = async () => {
    if (!window.confirm(`اتصال ${system.fa} ریست شود؟ برای ثبت مجدد، کد پیامکی تازه لازم است.`)) return;
    setBusy("reset");
    setMsg(null);
    try {
      const res = await api<{ ok: boolean; message?: string }>("/api/settings/system-tokens", {
        method: "POST",
        body: { action: "reset", system: system.key },
      });
      setMsg({ ok: true, text: res.message ?? "اتصال ریست شد." });
      setOtpSent(false);
      onConnected();
    } catch (err) {
      setMsg({ ok: false, text: (err as ApiClientError).message });
    } finally {
      setBusy("");
    }
  };

  const requestOtp = async () => {
    setBusy("otp");
    setMsg(null);
    try {
      const res = await api<{ ok: boolean; message?: string }>("/api/settings/system-tokens", {
        method: "POST",
        body: { action: "request-otp", system: system.key, phone },
      });
      setOtpSent(true);
      setMsg({ ok: true, text: res.message ?? "کد پیامکی ارسال شد." });
    } catch (err) {
      const e = err as ApiClientError;
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy("");
    }
  };

  const verify = async () => {
    setBusy("verify");
    setMsg(null);
    try {
      const res = await api<{ ok: boolean; message?: string; horizonIso?: string | null }>("/api/settings/system-tokens", {
        method: "POST",
        body: { action: "verify", system: system.key, phone, code },
      });
      setMsg({ ok: true, text: `${res.message ?? "اتصال برقرار شد."} استخراج اطلاعات مالک/درخواست در پس‌زمینه آغاز شد.` });
      setCode("");
      setOtpSent(false);
      onConnected();
    } catch (err) {
      const e = err as ApiClientError;
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy("");
    }
  };

  const discoveryFa = status?.discovery?.state ? DISCOVERY_STATE_FA[status.discovery.state] ?? status.discovery.state : null;

  return (
    <div className="rounded-xl border bg-card p-4 space-y-3" data-testid={`system-token-${system.key}`}>
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold">{system.fa}</h3>
          <p className="text-[11px] text-muted-foreground">{system.hint}</p>
        </div>
        <div className="flex items-center gap-1.5">
          {effectiveState(status) !== "disconnected" && (
            <button
              type="button"
              onClick={resetConnection}
              disabled={busy !== ""}
              className="text-muted-foreground hover:text-destructive transition-colors disabled:opacity-50"
              aria-label={`ریست اتصال ${system.fa}`}
              title="ریست اتصال (ثبت مجدد با کد پیامکی)"
              data-testid={`system-token-reset-${system.key}`}
            >
              {busy === "reset" ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden /> : <RotateCcw className="w-3 h-3" aria-hidden />}
            </button>
          )}
          {badgeFor(effectiveState(status))}
        </div>
      </div>

      {(status?.obtainedAtIso || status?.horizonIso) && (
        <p className="text-[10px] text-muted-foreground">
          {status?.obtainedAtIso && <>آخرین اتصال: {faDateTime(status.obtainedAtIso)}</>}
          {status?.horizonIso && <> · اعتبار زنجیرهٔ تمدید تا: {faDateTime(status.horizonIso)}</>}
          {status?.hasRefreshToken === false && status?.state !== "disconnected" && " · بدون زنجیرهٔ تمدید خودکار"}
        </p>
      )}
      {discoveryFa && (
        <p className="text-[10px] text-muted-foreground">آخرین استخراج: {discoveryFa}{status?.discovery?.updatedAt ? ` — ${faDateTime(status.discovery.updatedAt)}` : ""}</p>
      )}

      <div className="space-y-2">
        <div className="flex gap-2">
          <Input
            inputMode={system.key === "azarmelk" ? "numeric" : "tel"}
            placeholder="شماره موبایل (۰۹…)"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="text-xs h-9"
            aria-label={`شماره موبایل ${system.fa}`}
          />
          <Button type="button" size="sm" variant="secondary" className="h-9 shrink-0" disabled={busy !== "" || phone.trim().length < 10} onClick={requestOtp}>
            {busy === "otp" ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Send className="w-4 h-4" aria-hidden />}
            دریافت کد پیامکی
          </Button>
        </div>
        {otpSent && (
          <div className="flex gap-2">
            <Input
              inputMode="numeric"
              placeholder="کد پیامکی"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="text-xs h-9"
              aria-label={`کد پیامکی ${system.fa}`}
            />
            <Button type="button" size="sm" className="h-9 shrink-0" disabled={busy !== "" || code.trim().length < 4} onClick={verify}>
              {busy === "verify" ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Wifi className="w-4 h-4" aria-hidden />}
              اتصال
            </Button>
          </div>
        )}
      </div>

      {msg && (
        <p className={`text-[11px] leading-5 ${msg.ok ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`} role="status">
          {msg.text}
        </p>
      )}
    </div>
  );
}

/* ─────────────────────── کارت ARM/PM ملک تبریز (الگوی async رله) ─────────────────────── */

function MelkTabrizSystemCard({
  system,
  status,
  onConnected,
}: {
  system: { key: "arm" | "pm"; fa: string; hint: string; endpoint: string };
  status: { connected: boolean };
  onConnected: () => void;
}) {
  /**
   * DIR-ASH-GOLDEN100-20261227 (گام سوم مالک — الف): کدپرسنلی مالک (۴۱۰۰۳۱۳۲۰)
   * به‌صورت پیش‌فرض در ARM (MTB) و PM (MTB) پر می‌شود تا هر بار نیاز به تایپ
   * نباشد (قابل ویرایش است — عین حکم مالک).
   */
  const [personnelCode, setPersonnelCode] = useState("410031320");
  const [code, setCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState<"" | "otp" | "verify">("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const runJob = async (body: Record<string, unknown>, phase: "otp" | "verify") => {
    const started = await api<AsyncJobResponse>(system.endpoint, { method: "POST", body });
    if (!started?.jobId) {
      // پاسخ سنک عقبه (نسل قبل) — پیام مستقیم
      return { ok: Boolean(started?.ok), text: started?.message ?? "" };
    }
    const polled = await pollRelayJob<{ message?: string; alreadySent?: boolean }>(started.jobId, { auth: true });
    if (polled.ok) {
      return { ok: true, text: polled.result?.message ?? "انجام شد." };
    }
    return { ok: false, text: polled.error?.message ?? "عملیات ناموفق بود." };
  };

  const requestOtp = async () => {
    setBusy("otp");
    setMsg(null);
    try {
      const res = await runJob({ action: "start-otp", personnelCode }, "otp");
      setOtpSent(true);
      setMsg({ ok: res.ok, text: res.text || "کد پیامکی ارسال شد." });
    } catch (err) {
      setMsg({ ok: false, text: (err as ApiClientError).message });
    } finally {
      setBusy("");
    }
  };

  const verify = async () => {
    setBusy("verify");
    setMsg(null);
    try {
      const res = await runJob(
        system.key === "arm" ? { action: "verify", personnelCode, otp: code } : { action: "verify", personnelCode, code },
        "verify",
      );
      setMsg({ ok: res.ok, text: res.text || (res.ok ? "اتصال برقرار شد." : "اتصال ناموفق بود.") });
      if (res.ok) {
        setCode("");
        setOtpSent(false);
        onConnected();
      }
    } catch (err) {
      setMsg({ ok: false, text: (err as ApiClientError).message });
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="rounded-xl border bg-card p-4 space-y-3" data-testid={`system-token-${system.key}`}>
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold">{system.fa}</h3>
          <p className="text-[11px] text-muted-foreground">{system.hint}</p>
        </div>
        {badgeFor(status.connected ? "connected" : "disconnected")}
      </div>

      <div className="space-y-2">
        <div className="flex gap-2">
          <Input
            inputMode="numeric"
            placeholder="کد پرسنلی"
            value={personnelCode}
            onChange={(e) => setPersonnelCode(e.target.value)}
            className="text-xs h-9"
            aria-label={`کد پرسنلی ${system.fa}`}
          />
          <Button type="button" size="sm" variant="secondary" className="h-9 shrink-0" disabled={busy !== "" || personnelCode.trim().length < 4} onClick={requestOtp}>
            {busy === "otp" ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Send className="w-4 h-4" aria-hidden />}
            دریافت کد پیامکی
          </Button>
        </div>
        {otpSent && (
          <div className="flex gap-2">
            <Input
              inputMode="numeric"
              placeholder="کد پیامکی"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="text-xs h-9"
              aria-label={`کد پیامکی ${system.fa}`}
            />
            <Button type="button" size="sm" className="h-9 shrink-0" disabled={busy !== "" || code.trim().length < 4} onClick={verify}>
              {busy === "verify" ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Wifi className="w-4 h-4" aria-hidden />}
              اتصال
            </Button>
          </div>
        )}
      </div>

      {msg && (
        <p className={`text-[11px] leading-5 ${msg.ok ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`} role="status">
          {msg.text}
        </p>
      )}
    </div>
  );
}

/** وضعیت فارسی سینک ملکتون (صداقت — DIR-MKT-EXPAND-002) */
const MKT_SYNC_STATE_FA: Record<string, string> = {
  ok: "سینک موفق",
  auth_required: "در انتظار ثبت اعتبارنامه",
  auth_failed: "اعتبارنامهٔ ردشده — ثبت مجدد",
  network: "سامانه از این سرور در دسترس نیست (مسیر شبکه)",
  no_data: "منبع دادهٔ جدید نداشت",
  running: "در حال سینک...",
  done: "سینک موفق",
};

/* ─────────────── کارت ملکتون MKT (حساب شخصی — نام کاربری + رمز عبور) ─────────────── */

/** وضعیت ملکتون از GET /api/settings/system-tokens → melketun (DIR-MKT-EXPAND-002 گام سوم) */
interface MktStatus {
  key: "melketun";
  fa: string;
  short: string;
  hasCredentials: boolean;
  lastSyncState: string | null;
  lastSyncDetail: string | null;
  lastSyncAt: string | null;
  rows: { listings: number; experts: number; requests: number };
  apiBase: string;
  website: string;
}

function MelketunSystemCard({ status, onConnected }: { status: MktStatus | null; onConnected: () => void }) {
  /**
   * DIR-OWNER-ACCOUNT-RENAME-2026-12-26 (گام پنجم مالک — ثالثاً) — یوزر و پسورد
   * MKT به صورت پیش‌فرض پر می‌شود تا هر بار نیاز به تایپ یوزر و پسورد نباشد
   * (User: Sarmasti · Password: sar@3381 — عین حکم مالک؛ قابل ویرایش).
   */
  const [username, setUsername] = useState("Sarmasti");
  const [password, setPassword] = useState("sar@3381");
  const [busy, setBusy] = useState<"" | "connect" | "reset" | "sync">("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  /** اتصال ملکتون — راز فقط به خزانهٔ AES-256 سرور می‌رود (هرگز ذخیرهٔ محلی/لاگ ندارد) */
  const connect = async () => {
    setBusy("connect");
    setMsg(null);
    try {
      const res = await api<{ ok: boolean; message?: string; code?: string }>("/api/settings/system-tokens", {
        method: "POST",
        body: { action: "connect-mkt", username, password, ownerMobile: "09148412583" },
      });
      setMsg({ ok: true, text: res.message ?? "اتصال MKT ثبت شد." });
      setPassword(""); // رمز هرگز در UI نمی‌ماند
      onConnected();
    } catch (err) {
      setMsg({ ok: false, text: (err as ApiClientError).message });
    } finally {
      setBusy("");
    }
  };

  const resetConnection = async () => {
    if (!window.confirm("اتصال MKT ریست شود؟ برای ثبت مجدد، نام کاربری و رمز عبور لازم است.")) return;
    setBusy("reset");
    setMsg(null);
    try {
      const res = await api<{ ok: boolean; message?: string }>("/api/settings/system-tokens", {
        method: "POST",
        body: { action: "reset-mkt" },
      });
      setMsg({ ok: true, text: res.message ?? "اتصال MKT پاک شد." });
      onConnected();
    } catch (err) {
      setMsg({ ok: false, text: (err as ApiClientError).message });
    } finally {
      setBusy("");
    }
  };

  const syncNow = async () => {
    setBusy("sync");
    setMsg(null);
    try {
      const res = await api<{ ok: boolean; stats?: { state?: string; detail?: string } }>("/api/settings/system-tokens", {
        method: "POST",
        body: { action: "sync-mkt" },
      });
      setMsg({
        ok: true,
        text: res.stats?.detail ?? `سینک MKT: ${res.stats?.state ?? "انجام شد"}`,
      });
      onConnected();
    } catch (err) {
      setMsg({ ok: false, text: (err as ApiClientError).message });
    } finally {
      setBusy("");
    }
  };

  const state: "connected" | "expired" | "disconnected" =
    !status ? "disconnected" : status.hasCredentials ? (status.lastSyncState === "auth_failed" ? "expired" : "connected") : "disconnected";
  const syncFa = status?.lastSyncState ? MKT_SYNC_STATE_FA[status.lastSyncState] ?? status.lastSyncState : null;

  return (
    <div className="rounded-xl border bg-card p-4 space-y-3" data-testid="system-token-melketun">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold" title="MKT — CRM اختصاصی">MKT</h3>
          <p className="text-[11px] text-muted-foreground">CRM اختصاصی (melketun.app) — نام کاربری + رمز عبور</p>
        </div>
        <div className="flex items-center gap-1.5">
          {state !== "disconnected" && (
            <button
              type="button"
              onClick={resetConnection}
              disabled={busy !== ""}
              className="text-muted-foreground hover:text-destructive transition-colors disabled:opacity-50"
              aria-label="ریست اتصال MKT"
              title="ریست اتصال (ثبت مجدد با نام کاربری و رمز عبور)"
              data-testid="system-token-reset-melketun"
            >
              {busy === "reset" ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden /> : <RotateCcw className="w-3 h-3" aria-hidden />}
            </button>
          )}
          {badgeFor(state)}
        </div>
      </div>

      {status?.rows && (
        <p className="text-[10px] text-muted-foreground tabular-nums">
          دادهٔ ثبت‌شدهٔ MKT: {faNumber(status.rows.listings)} آگهی · {faNumber(status.rows.requests)} درخواست · {faNumber(status.rows.experts)} کارشناس
          {syncFa ? <> · آخرین سینک: {syncFa}{status.lastSyncAt ? ` — ${faDateTime(status.lastSyncAt)}` : ""}</> : null}
        </p>
      )}
      {status?.lastSyncDetail && state !== "disconnected" && (
        <p className="text-[10px] leading-5 text-muted-foreground">جزئیات آخرین سینک: {status.lastSyncDetail}</p>
      )}

      <div className="space-y-2">
        <Input
          placeholder="نام کاربری MKT"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="text-xs h-9"
          aria-label="نام کاربری MKT"
          autoComplete="off"
        />
        <div className="flex gap-2">
          <Input
            type="password"
            placeholder="رمز عبور MKT"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="text-xs h-9"
            aria-label="رمز عبور MKT"
            autoComplete="new-password"
          />
          <Button type="button" size="sm" className="h-9 shrink-0" disabled={busy !== "" || !username.trim() || !password} onClick={connect}>
            {busy === "connect" ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Wifi className="w-4 h-4" aria-hidden />}
            اتصال
          </Button>
        </div>
        {state !== "disconnected" && (
          <div className="flex items-center justify-between">
            <Button type="button" size="sm" variant="secondary" className="h-8 text-[11px]" disabled={busy !== ""} onClick={syncNow}>
              {busy === "sync" ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <RefreshCw className="w-3.5 h-3.5" aria-hidden />}
              سینک فوری MKT (M1 + M2 + M4)
            </Button>
            <span className="text-[10px] text-muted-foreground">چرخهٔ خودکار: هر ۶ ساعت</span>
          </div>
        )}
      </div>

      {msg && (
        <p className={`text-[11px] leading-5 ${msg.ok ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`} role="status">
          {msg.text}
        </p>
      )}
      <p className="text-[9.5px] leading-4 text-muted-foreground">
        رمز عبور فقط در خزانهٔ رمزنگاری‌شدهٔ AES-256-GCM سرور ذخیره می‌شود (vault:department:MKT:credentials) — هرگز در env، کد یا لاگ نمی‌نشیند؛ پس از اتصال، چرخهٔ خودکار هر ۶ ساعت M1 آگهی (+مالک خصوصی) · M2 درخواست (+متقاضی) · M4 کارشناسان را از CRM melketun.app استخراج و در فهرست‌های چهارگانه ثبت می‌کند.
      </p>
    </div>
  );
}

/* ─────────────── کارت آشیانه ASH (توکن با موبایل مالک + کدپیامکی · گام سوم مالک — اصلاح) ─────────────── */

/** وضعیت آشیانه از GET /api/settings/system-tokens → ashyaneh */
interface AshStatus {
  key: "ashyaneh";
  fa: string;
  short: string;
  hasCredentials: boolean;
  /** گام سوم مالک — روش اتصال برقرارشده (otp = موبایل مالک + کدپیامکی) */
  authKind?: "otp" | "password" | null;
  /** گام سوم مالک — شمارهٔ متصل (موبایل مالک) */
  phone?: string | null;
  lastSyncState: string | null;
  lastSyncDetail: string | null;
  lastSyncAt: string | null;
  rows: { listings: number; owners: number; requests: number; experts?: number };
  website: string;
}

/** وضعیت فارسی استخراج حساس آشیانه (صداقت — عین الگوی MKT) */
const ASH_SYNC_STATE_FA: Record<string, string> = {
  ok: "استخراج موفق",
  auth_required: "در انتظار اتصال با کد پیامکی",
  auth_failed: "سشن ردشده — اتصال مجدد با کد تازه",
  network: "سایت آشیانه از این سرور در دسترس نیست",
  no_data: "دادهٔ جدیدی برای ثبت نداشت",
};

/**
 * گام سوم مالک (اصلاح): کارت توکن ASH — «موبایل مالک + کد پیامکی» (عین کارت‌های
 * جهات KSH/RLM/AZM): ۱) دریافت کد ۵ رقمی ۲) تأیید کد → سشن داشبورد در خزانه →
 * استخراج «ستون مالک + ستون آدرس» (M1) و «درخواست‌های بازدید با ستون متقاضی» (M2)
 * از داشبورد ashyaneh.co در پس‌زمینه (عین شاهکار آذرملک).
 */
function AshyanehSystemCard({ status, onConnected }: { status: AshStatus | null; onConnected: () => void }) {
  /**
   * DIR-ASH-GOLDEN100-20261227 (گام سوم مالک — ج): موبایل مالک (۰۹۱۴۸۴۱۲۵۸۳)
   * به‌صورت پیش‌فرض در کارت ASH پر می‌شود تا هر بار نیاز به تایپ نباشد
   * (قابل ویرایش است — عین کارت‌های جهات KSH/RLM/AZM).
   */
  const [phone, setPhone] = useState("09148412583");
  const [code, setCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState<"" | "otp" | "verify" | "reset" | "sync">("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  /** گام ۱ — ارسال کد تایید ۵ رقمی به موبایل مالک (فرم رسمی «ارسال کد یکبار مصرف» سایت) */
  const requestOtp = async () => {
    setBusy("otp");
    setMsg(null);
    try {
      const res = await api<{ ok: boolean; message?: string }>("/api/settings/system-tokens", {
        method: "POST",
        body: { action: "request-otp-ash", phone },
      });
      setOtpSent(true);
      setMsg({ ok: true, text: res.message ?? "کد پیامکی ارسال شد." });
    } catch (err) {
      setMsg({ ok: false, text: (err as ApiClientError).message });
    } finally {
      setBusy("");
    }
  };

  /** گام ۲ — تأیید کد ۵ رقمی → توکن ASH برقرار + استخراج خودکار در پس‌زمینه */
  const verify = async () => {
    setBusy("verify");
    setMsg(null);
    try {
      const res = await api<{ ok: boolean; message?: string }>("/api/settings/system-tokens", {
        method: "POST",
        body: { action: "verify-ash-otp", phone, code },
      });
      setMsg({ ok: true, text: `${res.message ?? "اتصال برقرار شد."} — استخراج M1 مالک/آدرس + M2 متقاضی در پس‌زمینه آغاز شد.` });
      setCode("");
      setOtpSent(false);
      setPhone("");
      onConnected();
    } catch (err) {
      setMsg({ ok: false, text: (err as ApiClientError).message });
    } finally {
      setBusy("");
    }
  };

  /** کلید ریست مالک — سشن خزانه با فرمان صریح پاک می‌شود؛ ثبت مجدد با کد پیامکی تازه */
  const resetConnection = async () => {
    if (!window.confirm("اتصال ASH ریست شود؟ برای ثبت مجدد، کد پیامکی تازه لازم است.")) return;
    setBusy("reset");
    setMsg(null);
    try {
      const res = await api<{ ok: boolean; message?: string }>("/api/settings/system-tokens", {
        method: "POST",
        body: { action: "reset-ash" },
      });
      setMsg({ ok: res.ok, text: res.message ?? (res.ok ? "اتصال ASH پاک شد." : "پاک‌سازی ناموفق بود.") });
      setOtpSent(false);
      onConnected();
    } catch (err) {
      setMsg({ ok: false, text: (err as ApiClientError).message });
    } finally {
      setBusy("");
    }
  };

  /** استخراج فوری حساس (شفافیت) */
  const syncNow = async () => {
    setBusy("sync");
    setMsg(null);
    try {
      const res = await api<{ ok: boolean; stats?: { state?: string; detail?: string } }>("/api/settings/system-tokens", {
        method: "POST",
        body: { action: "sync-ash" },
      });
      setMsg({ ok: true, text: res.stats?.detail ?? `استخراج ASH: ${res.stats?.state ?? "انجام شد"}` });
      onConnected();
    } catch (err) {
      setMsg({ ok: false, text: (err as ApiClientError).message });
    } finally {
      setBusy("");
    }
  };

  const state: "connected" | "expired" | "disconnected" =
    !status ? "disconnected" : status.hasCredentials ? (status.lastSyncState === "auth_failed" || status.lastSyncState === "auth_required" ? "expired" : "connected") : "disconnected";
  const syncFa = status?.lastSyncState ? ASH_SYNC_STATE_FA[status.lastSyncState] ?? status.lastSyncState : null;
  const digits = code.replace(/[^0-9۰-۹]/g, "");
  const codeComplete = digits.length === 5;

  return (
    <div className="rounded-xl border bg-card p-4 space-y-3" data-testid="system-token-ashyaneh">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold" title="ASH — املاک آشیانه تبریز">ASH</h3>
          <p className="text-[11px] text-muted-foreground">املاک آشیانه تبریز (ashyaneh.co) — موبایل مالک + کد پیامکی</p>
        </div>
        <div className="flex items-center gap-1.5">
          {state !== "disconnected" && (
            <button
              type="button"
              onClick={resetConnection}
              disabled={busy !== ""}
              className="text-muted-foreground hover:text-destructive transition-colors disabled:opacity-50"
              aria-label="ریست اتصال ASH"
              title="ریست اتصال (ثبت مجدد با کد پیامکی)"
              data-testid="system-token-reset-ashyaneh"
            >
              {busy === "reset" ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden /> : <RotateCcw className="w-3 h-3" aria-hidden />}
            </button>
          )}
          {badgeFor(state)}
        </div>
      </div>

      {status?.phone && state !== "disconnected" && (
        <p className="text-[10px] text-muted-foreground tabular-nums">
          متصل با شماره {status.phone}
          {status.authKind === "otp" ? " (کد پیامکی)" : ""}
        </p>
      )}
      {status?.rows && (
        <p className="text-[10px] text-muted-foreground tabular-nums">
          دادهٔ ثبت‌شدهٔ ASH: {faNumber(status.rows.listings)} آگهی · {faNumber(status.rows.owners)} با اطلاعات مالک · {faNumber(status.rows.requests)} درخواست
          {syncFa ? <> · آخرین استخراج: {syncFa}{status.lastSyncAt ? ` — ${faDateTime(status.lastSyncAt)}` : ""}</> : null}
        </p>
      )}
      {status?.lastSyncDetail && state !== "disconnected" && (
        <p className="text-[10px] leading-5 text-muted-foreground">جزئیات آخرین استخراج: {status.lastSyncDetail}</p>
      )}

      <div className="space-y-2">
        <Input
          inputMode="numeric"
          placeholder="موبایل مالک (۰۹…)"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="text-xs h-9"
          aria-label="موبایل مالک برای توکن ASH"
          autoComplete="off"
          dir="ltr"
        />
        {!otpSent ? (
          <Button
            type="button"
            size="sm"
            className="h-9 w-full"
            disabled={busy !== "" || phone.trim().length < 11}
            onClick={requestOtp}
            data-testid="system-token-ash-otp"
          >
            {busy === "otp" ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Send className="w-4 h-4" aria-hidden />}
            دریافت کد پیامکی
          </Button>
        ) : (
          <div className="flex gap-2">
            <Input
              inputMode="numeric"
              placeholder="کد ۵ رقمی پیامکی"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="text-xs h-9 text-center tabular-nums tracking-[0.35em]"
              aria-label="کد تایید ۵ رقمی آشیانه"
              autoComplete="one-time-code"
              dir="ltr"
              maxLength={5}
            />
            <Button type="button" size="sm" className="h-9 shrink-0" disabled={busy !== "" || !codeComplete} onClick={verify} data-testid="system-token-ash-verify">
              {busy === "verify" ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <ShieldCheck className="w-4 h-4" aria-hidden />}
              تأیید و اتصال
            </Button>
          </div>
        )}
        {state !== "disconnected" && (
          <div className="flex items-center justify-between">
            <Button type="button" size="sm" variant="secondary" className="h-8 text-[11px]" disabled={busy !== ""} onClick={syncNow}>
              {busy === "sync" ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden />}
              استخراج فوری ASH (M1 مالک/آدرس + M2 متقاضی)
            </Button>
            <span className="text-[10px] text-muted-foreground">منبع: داشبورد ashyaneh.co</span>
          </div>
        )}
      </div>

      {msg && (
        <p className={`text-[11px] leading-5 ${msg.ok ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`} role="status">
          {msg.text}
        </p>
      )}
      <p className="text-[9.5px] leading-4 text-muted-foreground">
        سشن ورود کد یکبار مصرف فقط در خزانهٔ رمزنگاری‌شدهٔ AES-256-GCM سرور ذخیره می‌شود (vault:department:ASH) — هرگز در env، کد یا لاگ نمی‌نشیند؛ پس از اتصال، استخراج حساس «ستون مالک + ستون آدرس» در فهرست آگهی (M1) و «درخواست‌های بازدید با ستون متقاضی» در فهرست درخواست (M2) از داشبورد ashyaneh.co در پس‌زمینه انجام می‌شود (عین شاهکار آذرملک).
      </p>
    </div>
  );
}

/* ─────────────────────────── بخش اصلی (نخستین بخش تنظیمات) ─────────────────────────── */

const JAHAT_SYSTEMS = [
  { key: "kalanshahr" as const, fa: "KSH", hint: "موبایل + کد پیامکی — KSH (پلتفرم جهات)" },
  { key: "royalmelk" as const, fa: "RLM", hint: "موبایل + کد پیامکی — RLM (پلتفرم جهات)" },
  { key: "azarmelk" as const, fa: "AZM", hint: "موبایل + کد پیامکی — AZM (سایت خودش)" },
];

export function SystemTokensSection() {
  const [data, setData] = useState<TokensStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const aliveRef = useRef(true);

  const load = useCallback(async () => {
    try {
      const res = await api<TokensStatusResponse>("/api/settings/system-tokens", { timeoutMs: 15_000 });
      if (aliveRef.current) setData(res);
    } catch {
      // بی‌صدا — کارت‌ها وضعیت «متصل نیست» صادقانه نشان می‌دهند
    } finally {
      if (aliveRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    void load();
    const timer = setInterval(() => void load(), 30_000);
    return () => {
      aliveRef.current = false;
      clearInterval(timer);
    };
  }, [load]);

  const jahatBy = new Map<string, JahatStatus>((data?.jahat ?? []).map((j) => [j.key, j]));
  const tabriz = data?.tabriz;
  const azmDiscovery = jahatBy.get("azarmelk")?.discovery?.state === "subscription_required";

  return (
    <section className="space-y-3" data-testid="system-tokens-section">
      {/* سربرگ بخش — نخستین بخش تنظیمات (نکتهٔ ۱) */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-primary" aria-hidden />
          <div>
            <h2 className="text-sm font-bold">حساب مالک</h2>
            <p className="text-[11px] text-muted-foreground">
              اتصال حساب شخصی به هفت سامانه — پس از اتصال، استخراج «اطلاعات مالک» در فهرست آگهی و «اطلاعات درخواست» در فهرست درخواست هر دپارتمان در پس‌زمینه انجام می‌شود
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setRefreshing(true);
            void load();
          }}
          className="text-muted-foreground hover:text-foreground transition-colors"
          aria-label="بازخوانی وضعیت حساب مالک"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden />
        </button>
      </div>

      {loading ? (
        <div className="rounded-xl border bg-card p-6 flex items-center gap-2 text-muted-foreground text-xs">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
          در حال خواندن وضعیت اتصال سامانه‌ها…
        </div>
      ) : (
        <>
          {/* ملک تبریز: ARM + PM (کدپرسنلی + کدپیامکی) */}
          <div className="grid gap-3 md:grid-cols-2">
            <MelkTabrizSystemCard
              system={{ key: "arm", fa: "ARM (MTB)", hint: "کدپرسنلی + کد پیامکی — سامانهٔ آگهی MTB", endpoint: "/api/arm/connection" }}
              status={{ connected: Boolean(tabriz?.arm.connected) }}
              onConnected={() => void load()}
            />
            <MelkTabrizSystemCard
              system={{ key: "pm", fa: "PM (MTB)", hint: "کدپرسنلی + کد پیامکی — سامانهٔ پرسنلی MTB", endpoint: "/api/pm/connection" }}
              status={{ connected: tabriz?.pm.status === "connected" && tabriz.pm.hasToken }}
              onConnected={() => void load()}
            />
          </div>

          {/* جهات: KSH/RLM/AZM (موبایل + کدپیامکی) */}
          <div className="grid gap-3 md:grid-cols-3">
            {JAHAT_SYSTEMS.map((s) => (
              <JahatSystemCard key={s.key} system={s} status={jahatBy.get(s.key)} onConnected={() => void load()} />
            ))}
          </div>

          {/* DIR-MKT-EXPAND-002 · گام سوم (نکتهٔ ۳) — ملکتون MKT (نام کاربری + رمز عبور) */}
          <MelketunSystemCard status={data?.melketun ?? null} onConnected={() => void load()} />

          {/* DIR-ASH-SENSITIVE-EXTRACT-001 — آشیانه ASH (موبایل + رمز عبور · شاهکار M1 مالک/آدرس + M2 متقاضی) */}
          <AshyanehSystemCard status={data?.ashyaneh ?? null} onConnected={() => void load()} />

          {/* صداقت: هشدار اشتراک (۴۰۲) — اقدام‌پذیر */}
          {azmDiscovery && (
            <div className="rounded-xl border border-amber-600/30 bg-amber-600/5 p-3 flex items-start gap-2" role="alert">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden />
              <p className="text-[11px] leading-5 text-amber-800 dark:text-amber-400">
                اشتراک سامانهٔ AZM (پنل jahatCRM) به پایان رسیده است — اتصال معتبر است اما سامانه داده را پشت دیوار اشتراک (HTTP 402) نگه داشته. برای استخراج مالک/درخواست، اشتراک سامانهٔ مربوطه را تمدید کنید.
              </p>
            </div>
          )}

          {/* وضعیت کشف ملک تبریز (شفافیت) */}
          {tabriz?.discovery?.state && (
            <p className="text-[10px] text-muted-foreground flex items-center gap-1">
              <Landmark className="w-3 h-3" aria-hidden />
              آخرین استخراج MTB: {DISCOVERY_STATE_FA[tabriz.discovery.state] ?? tabriz.discovery.state}
              {tabriz.discovery.updatedAt ? ` — ${faDateTime(tabriz.discovery.updatedAt)}` : ""}
            </p>
          )}
        </>
      )}
    </section>
  );
}
