"use client";

/**
 * کاشی «تغییرات» — صفحهٔ اصلی (DIR-CHANGES-TILE-002 · دستور مالک ۱۴۰۵/۰۸/۲۹)
 * ---------------------------------------------------------------------------
 * ساختار تازه (فقط همین‌ها — سایر بخش‌ها حذف شد):
 *   ۰) حالت تمام‌ظرفیت (گام سوم): کلیدهای «تمام ظرفیت»/«حالت عادی» (DIR-FF-CAP-502)
 *      + وضعیت رلهٔ ترموکس + صف اولویت‌ها + تلاش مجدد خودکار روی ۵۰۲/۵۰۴ دروازه
 *   ۱) کدآگهی — تغییر در کد · حذف کد
 *   ۲) کددرخواست — تغییر در کد · حذف کد
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Zap, ZapOff, RefreshCw, Building2, ClipboardList, Loader2, Smartphone, Cpu } from "lucide-react";
import type { TilePageProps } from "@/core/tiles/tile-contract";
import { api, ApiClientError } from "@/lib/client/api";
// DIR-RES-GOV-001 — نبض فرمانده‌شده (خامساً): توقف در مخفی‌بودن + backoff
import { useGovernedInterval } from "@/hooks/use-governed-interval";
// PN-083 (بخش ۴) — کانال SSE: سرور تغییرات را Push می‌کند، نه کلاینت Poll
import { useLiveEvents } from "@/hooks/use-live-events";
import { toggleCapacitySessionResilient, type CapacityAction } from "@/lib/changes/capacity-client";
import { faNumber } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { RequestChangesPanel } from "./RequestChangesPanel";
import { ListingChangesPanel } from "./ListingChangesPanel";
// CONSTITUTION-2.1 · قانون ۱۹ — پنل بروزرسانی کارشناسان مبدا در کاشی «تغییرات»
import { UserCheck } from "lucide-react";

interface ExpertFieldChangeView {
  field: string;
  from: unknown;
  to: unknown;
  kind: string;
  source: string;
  confidence: number;
  at: string;
  runId: string;
}

interface ExpertUpdateItemView {
  entity: "listing" | "request";
  code: string;
  title: string | null;
  by: string | null;
  at: string | null;
  changes: ExpertFieldChangeView[];
}

interface SessionView {
  active: boolean;
  session: { startedAt: string; actorName: string; note: string; expiresAt: string; actor: string; started: { queuePending: number; queueDispatched: number } } | null;
  expiresInMs: number | null;
  maxMs: number;
}

interface ChangesStatus {
  ok: boolean;
  session: SessionView;
  relay: {
    mode: string;
    active: boolean;
    relayModeActive: boolean;
    online: boolean;
    devices: Array<{ label: string; online: boolean; served: number; errors: number; lastRoundtripMs: number | null }>;
    queue: { pending: number; dispatched: number; done24h: number; failed24h: number; expired24h: number };
  };
  priorityQueue: { changes: number; interactive: number; bulk: number } | null;
  expertUpdates?: ExpertUpdateItemView[];
  role: string;
}

export function ChangesPage({ userRole }: TilePageProps) {
  const { toast } = useToast();
  const [status, setStatus] = useState<ChangesStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);
  // DIR-FF-CAP-502/ثالثاً — پیشرفت تلاش مجدد خودکار روی خطای گذرای ۵۰۲/۵۰۴ دروازه
  const [capacityRetry, setCapacityRetry] = useState<{ attempt: number; total: number } | null>(null);
  // PN-083 (بخش ۴) — وضعیت سلامت SSE: سالم = نبض ۱۵ث خاموش · مرده = fallback فرمانده‌شده
  const sseAlive = useRef(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<ChangesStatus>("/api/changes", { timeoutMs: 30_000 });
      setStatus(res);
    } catch {
      /* نمایش صادقانه در کارت وضعیت */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // PN-083 (بخش ۴) — پروتکل تغییرات زنده: Push به‌جای Poll —
  // سرور با SSE وضعیت فشرده را فقط هنگام «تغییر واقعی» می‌راند؛ ترافیک انتظارِ
  // قبلی (GET کامل ۶KB هر ۱۵ث × هر کلاینت) → نبض ~۲۰ث چندبایتی + رویداد ریز.
  useLiveEvents(["changes"], {
    onEvent: (name, data) => {
      if (name === "changes-status") {
        const d = data as { session?: Partial<SessionView>; relay?: ChangesStatus["relay"]; priorityQueue?: ChangesStatus["priorityQueue"] };
        setStatus((prev) =>
          prev
            ? {
                ...prev,
                session: d.session
                  ? { ...prev.session, ...d.session, maxMs: prev.session?.maxMs ?? 3_600_000 }
                  : prev.session,
                relay: d.relay ?? prev.relay,
                priorityQueue: d.priorityQueue ?? prev.priorityQueue,
              }
            : prev,
        );
      }
    },
    // لایهٔ ۲ خوددرمانی — مرگ قطعی SSE → نبض فرمانده‌شدهٔ ۱۵ث برمی‌گردد
    onFallback: () => {
      sseAlive.current = false;
    },
    onReopen: () => {
      sseAlive.current = true;
      void load();
    },
  });

  // DIR-RES-GOV-001 — نبض ۱۵ثانیه‌ای فقط وقتی SSE مُرده است (fallback خوددرمان).
  // تایمر فرمانده‌شده هر ۱۵ث تیک می‌زند اما در سلامتِ SSE صفر بارگیری است.
  useGovernedInterval(() => {
    if (sseAlive.current) return; // SSE زنده — نیازی به Poll نیست
    void load();
  }, 15_000);

  /**
   * DIR-FF-CAP-502/ثالثاً — کلیدهای «تمام ظرفیت»/«حالت عادی» با تلاش مجدد پلکانی.
   * ریشه‌یابی ۵۰۲: خود مسیر سالم است (200 در ~۵۰ms)؛ ۵۰۲ از لبهٔ preview در
   * پنجره‌های بوت/بازیافت سندباکس (~۱۴۵ث) می‌آید. عملیات idempotent است پس تا
   * ۶ تلاش (۳/۸/۱۵/۳۰/۴۵ث) خوددرمان می‌شود و مالک خطا نمی‌بیند.
   */
  const toggleSession = async (action: CapacityAction) => {
    setToggling(true);
    setCapacityRetry(null);
    try {
      const res = await toggleCapacitySessionResilient(action, {
        onProgress: (p) => setCapacityRetry({ attempt: p.attempt, total: p.total }),
      });
      toast({ title: action === "begin" ? "حالت تمام‌ظرفیت فعال شد" : "حالت تمام‌ظرفیت پایان یافت", description: res.message });
      await load();
    } catch (err) {
      toast({ title: "خطا در تغییر حالت", description: (err as ApiClientError).message, variant: "destructive" });
    } finally {
      setToggling(false);
      setCapacityRetry(null);
    }
  };

  const s = status?.session;
  const relay = status?.relay;
  const pq = status?.priorityQueue;
  const exUpdates = status?.expertUpdates ?? [];
  const remainingMin = s?.expiresInMs != null ? Math.max(0, Math.ceil(s.expiresInMs / 60_000)) : null;

  return (
    <div className="space-y-4" data-tile-page="changes">
      {/* ── سربرگ ── */}
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div>
          <h2 className="text-lg font-bold">تغییرات — تغییر در کد و حذف کد (کدآگهی و کددرخواست)</h2>
          {/* DIR-DESC-CLEANUP-001/ثالثاً — توضیحات متنی سربرگ به دستور مالک حذف شد؛ فقط یادداشت نقش غیرمالک پابرجاست */}
          {userRole !== "OWNER" ? (
            <p className="text-xs text-muted-foreground mt-1 leading-5">این کاشی فقط برای مالک فعال است.</p>
          ) : null}
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading} className="gap-1 shrink-0">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> بروزرسانی وضعیت
        </Button>
      </div>

      {/* ── گام سوم: حالت تمام‌ظرفیت ── */}
      <Card className={s?.active ? "border-amber-400/60 shadow-md shadow-amber-500/10" : ""}>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Cpu className="h-4 w-4 text-amber-600" />
            حالت تمام‌ظرفیت ترموکس (گام سوم)
            {s?.active ? <Badge className="bg-amber-500 hover:bg-amber-500">فعال{remainingMin != null ? ` · ${remainingMin} دقیقه تا انقضای خودکار` : ""}</Badge> : <Badge variant="secondary">غیرفعال</Badge>}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* DIR-DESC-CLEANUP-001/اولاً — توضیحات متنی بخش به دستور مالک حذف شد (کارکرد پابرجا) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="rounded-lg border border-border bg-background/60 p-2 flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5 text-muted-foreground" />
              <div>
                <div className="text-muted-foreground text-[10px]">رلهٔ ترموکس</div>
                <div className="font-medium">{relay ? (relay.online ? "برخط ✓" : "آفلاین") : "—"}</div>
              </div>
            </div>
            <div className="rounded-lg border border-border bg-background/60 p-2">
              <div className="text-muted-foreground text-[10px]">صف رله (در انتظار)</div>
              <div className="font-medium font-mono" dir="ltr">{relay?.queue.pending ?? "—"} / {relay?.queue.dispatched ?? "—"} dispatched</div>
            </div>
            <div className="rounded-lg border border-border bg-background/60 p-2">
              <div className="text-muted-foreground text-[10px]">اولویت کاشی (۱۰)</div>
              <div className="font-medium font-mono" dir="ltr">{pq?.changes ?? "—"} آیتم</div>
            </div>
            <div className="rounded-lg border border-border bg-background/60 p-2">
              <div className="text-muted-foreground text-[10px]">انبوه معلق (۰-۴)</div>
              <div className="font-medium font-mono" dir="ltr">{pq?.bulk ?? "—"}</div>
            </div>
          </div>
          {s?.active && s.session ? (
            <div className="text-[11px] text-muted-foreground">
              شروع: {s.session.actorName}{s.session.note ? ` · ${s.session.note}` : ""}
            </div>
          ) : null}
          {capacityRetry ? (
            <p className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1.5" role="status" aria-live="polite">
              <Loader2 className="w-3 h-3 animate-spin" aria-hidden />
              خطای گذرای دروازه (۵۰۲/۵۰۴) — تلاش مجدد خودکار {faNumber(capacityRetry.attempt)} از {faNumber(capacityRetry.total)}… سرور در حال بازگشت است، کلید را آزاد نکنید.
            </p>
          ) : null}
          <div className="flex gap-2">
            <Button
              size="sm"
              onClick={() => toggleSession("begin")}
              disabled={toggling || s?.active}
              className="gap-1 bg-amber-600 hover:bg-amber-700"
            >
              {toggling ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
              تمام ظرفیت
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => toggleSession("end")}
              disabled={toggling || !s?.active}
              className="gap-1"
            >
              <ZapOff className="h-3.5 w-3.5" />
              حالت عادی
            </Button>
          </div>
          <p className="text-[10px] text-muted-foreground">
            در صورت قطعی گذرای دروازهٔ preview (خطای ۵۰۲)، کلیدها خودکار تا ۶ بار تلاش مجدد می‌کنند — عملیات ایمنِ تکرارپذیر است و داده‌ای تکراری نمی‌سازد.
          </p>
        </CardContent>
      </Card>

      {/* ── CONSTITUTION-2.1 · قانون ۱۹: بروزرسانی کارشناسان مبدا ── */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-emerald-600" />
            بروزرسانی‌های اعمال‌شدهٔ کارشناسان ملک تبریز
            <Badge className="bg-emerald-600 hover:bg-emerald-600" variant="default">
              {faNumber(exUpdates.length)} رکورد
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {exUpdates.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              هنوز بروزرسانی انسانیِ تازه‌ای از سامانهٔ مبدا (updated_at جدیدتر از آخرین سینک) اعمال نشده است — با نخستین سینک پس از تغییر کارشناس، اینجا نمایش داده می‌شود.
            </p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {exUpdates.map((u) => (
                <div key={`${u.entity}-${u.code}`} className="rounded-lg border border-border bg-background/60 p-2 text-xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 font-medium">
                      <Badge variant="secondary" className="text-[10px]">{u.entity === "listing" ? "آگهی" : "درخواست"}</Badge>
                      <span className="font-mono" dir="ltr">{u.code}</span>
                    </div>
                    <div className="text-[10px] text-muted-foreground" dir="ltr">
                      {u.at ? new Date(u.at).toLocaleString("fa-IR") : "—"} · اطمینان ۱٫۰
                    </div>
                  </div>
                  <ul className="mt-1.5 space-y-1">
                    {u.changes.slice(-4).reverse().map((c, i) => (
                      <li key={`${c.field}-${i}`} className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-[10px] text-muted-foreground" dir="ltr">{c.field}</span>
                        <span className="text-[10px] line-through opacity-60" dir="ltr">{String(c.from)}</span>
                        <span dir="ltr">←</span>
                        <span className="font-medium" dir="ltr">{String(c.to)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
          <p className="text-[10px] text-muted-foreground">
            قانون ۱۹: تغییر معتبر کارشناس مبدا (updated_at جدیدتر) بازنویسی می‌شود؛ دادهٔ کهنه/تکراری هرگز مقدار موجود را بازنویسی نمی‌کند (دادهٔ مقدس).
          </p>
        </CardContent>
      </Card>

      {/* ── دو بخش کاشی ── */}
      <Tabs defaultValue="listing">
        <TabsList className="grid w-full grid-cols-2 h-auto">
          <TabsTrigger value="listing" className="gap-1.5 text-xs py-2">
            <Building2 className="h-4 w-4" />
            ۱. کدآگهی — تغییر · حذف
          </TabsTrigger>
          <TabsTrigger value="request" className="gap-1.5 text-xs py-2">
            <ClipboardList className="h-4 w-4" />
            ۲. کددرخواست — تغییر · حذف
          </TabsTrigger>
        </TabsList>
        <TabsContent value="listing" className="mt-3">
          <ListingChangesPanel />
        </TabsContent>
        <TabsContent value="request" className="mt-3">
          <RequestChangesPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default ChangesPage;
