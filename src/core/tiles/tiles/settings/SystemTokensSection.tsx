"use client";

/**
 * بخش «توکن سامانه‌ها» — نخستین بخش تنظیمات (DIR-TOKEN-EXTRACT-001 · نکتهٔ ۱ حکم)
 * ---------------------------------------------------------------------------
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
import { faDateTime } from "@/lib/format";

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
  const [phone, setPhone] = useState("");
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
  const [personnelCode, setPersonnelCode] = useState("");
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

/* ─────────────────────────── بخش اصلی (نخستین بخش تنظیمات) ─────────────────────────── */

const JAHAT_SYSTEMS = [
  { key: "kalanshahr" as const, fa: "کلانشهر (KSH)", hint: "موبایل + کد پیامکی" },
  { key: "royalmelk" as const, fa: "رویال ملک (RLM)", hint: "موبایل + کد پیامکی" },
  { key: "azarmelk" as const, fa: "آذرملک (AZM)", hint: "موبایل + کد پیامکی" },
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
            <h2 className="text-sm font-bold">توکن سامانه‌ها</h2>
            <p className="text-[11px] text-muted-foreground">
              اتصال حساب شخصی به پنج سامانه — پس از اتصال، استخراج «اطلاعات مالک» در فهرست آگهی و «اطلاعات درخواست» در فهرست درخواست هر دپارتمان در پس‌زمینه انجام می‌شود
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
          aria-label="بازخوانی وضعیت توکن سامانه‌ها"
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
              system={{ key: "arm", fa: "ARM ملک تبریز", hint: "کدپرسنلی + کد پیامکی", endpoint: "/api/arm/connection" }}
              status={{ connected: Boolean(tabriz?.arm.connected) }}
              onConnected={() => void load()}
            />
            <MelkTabrizSystemCard
              system={{ key: "pm", fa: "PM ملک تبریز", hint: "کدپرسنلی + کد پیامکی", endpoint: "/api/pm/connection" }}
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

          {/* صداقت: هشدار اشتراک (۴۰۲) — اقدام‌پذیر */}
          {azmDiscovery && (
            <div className="rounded-xl border border-amber-600/30 bg-amber-600/5 p-3 flex items-start gap-2" role="alert">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden />
              <p className="text-[11px] leading-5 text-amber-800 dark:text-amber-400">
                اشتراک سامانهٔ آذرملک (پنل jahatCRM) به پایان رسیده است — اتصال معتبر است اما سامانه داده را پشت دیوار اشتراک (HTTP 402) نگه داشته. برای استخراج مالک/درخواست، اشتراک سامانهٔ مربوطه را تمدید کنید.
              </p>
            </div>
          )}

          {/* وضعیت کشف ملک تبریز (شفافیت) */}
          {tabriz?.discovery?.state && (
            <p className="text-[10px] text-muted-foreground flex items-center gap-1">
              <Landmark className="w-3 h-3" aria-hidden />
              آخرین استخراج ملک تبریز: {DISCOVERY_STATE_FA[tabriz.discovery.state] ?? tabriz.discovery.state}
              {tabriz.discovery.updatedAt ? ` — ${faDateTime(tabriz.discovery.updatedAt)}` : ""}
            </p>
          )}
        </>
      )}
    </section>
  );
}
