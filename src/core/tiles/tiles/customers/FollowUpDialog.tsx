"use client";

/**
 * FollowUpDialog — دیالوگ «ثبت اقدام/نتیجه» کاشی مشتریان (DIR-CUSTOMERS-TILE-001)
 * ---------------------------------------------------------------------------
 * اصل «بدون تایپ» (نکتهٔ بسیار مهم ۱ — دستور مالک): همهٔ ورودی‌های اصلی چیپ/دکمه‌ای‌اند.
 *
 * گام اول دستور مالک ۲۰۲۶-۱۲-۳۰ (بندهای ۴ تا ۸ و ۱۰):
 *   · بند ۴ — توضیح پایین سربرگ حذف شد (دیالوگ خلوت‌تر).
 *   · بند ۵ — نام بخش «اقدام:» و گزینه‌ها دقیقاً: پیام · پیشنهاد · بازدید · مذاکره.
 *   · بند ۶ — نام بخش «نتیجه اقدام:».
 *   · بند ۷ — نام بخش «توضیحات:» + گزینهٔ نتیجهٔ «تبدیل‌شده» حذف شد (بستن پرونده از
 *     مسیر پیش‌فرض نیست؛ انصراف هنوز می‌بندد و تبدیل‌شده میراث تاریخچه باقی می‌ماند).
 *   · بند ۸ — نام بخش «پیگیری بعدی:».
 *   · بند ۱۰ — هارمونی رنگی ثابت: هر بخش رنگ متمایز خود را دارد (اقدام=زمردی،
 *     نتیجه=بنفش، کدملک=کهربایی، توضیحات=آسمانی، پیگیری=نیلی) و رنگ هر گزینه در
 *     «همهٔ» بخش‌های کاشی عیناً همان است (تک‌منبع: RESULT_CLASS در types.ts).
 *
 * ورودی‌های اختیاری متن: کدملک (فقط برای پیشنهاد/بازدید) و «توضیحات» —
 * ثانیاً شورا ۲۰۲۶-۱۲-۳۰: امکان تایپ توضیحات (شرح شرایط خاص مشتری و نکات
 * جهت بازدیدهای آتی) — خالی ماندنش عادی است؛ در خط زمانی با فونت ریز ثبت می‌شود.
 *
 * قاعدهٔ موتور (نمای پایین دیالوگ): «هر نتیجه یک اقدام بعدی تولید می‌کند» —
 * کاربر می‌بیند قاعدهٔ خودکار چه پیگیری‌ای می‌سازد و با یک ضربه می‌پذیرد یا جابه‌جا می‌کند.
 */

import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Sparkles, Phone, Home, Eye, MessageSquare, Handshake, CalendarClock, NotebookPen } from "lucide-react";
import { api, ApiClientError } from "@/lib/client/api";
import { ruleForAction } from "@/lib/customer-follow/engine";
import type { CaseView, FollowActionKind, FollowActionResult } from "@/lib/customer-follow/types";
import { FOLLOW_TYPE_FA, RESULT_CLASS, RESULT_FA } from "@/lib/customer-follow/types";
import { faDigits } from "@/lib/jalali";

/** بند ۵ — گزینه‌های اقدام، دقیقاً به همین ترتیب: پیام · پیشنهاد · بازدید · مذاکره */
const KIND_OPTIONS: Array<{ value: FollowActionKind; label: string; icon: typeof Phone }> = [
  { value: "sms", label: "پیام", icon: MessageSquare },
  { value: "offer", label: "پیشنهاد", icon: Home },
  { value: "visit", label: "بازدید", icon: Eye },
  { value: "negotiation", label: "مذاکره", icon: Handshake },
];

/** بند ۷ — گزینهٔ تبدیل‌شده حذف شد (باقی گزینه‌ها عین موتور پیگیری‌اند) */
const RESULT_OPTIONS: FollowActionResult[] = [
  "liked",
  "disliked",
  "conditional",
  "new_offer",
  "no_feedback",
  "withdrawn",
];

/** بند ۱۰ — رنگ بخش‌ها: هر بخش هویت رنگی متمایز و ثابت خود را دارد */
const SECTION_ACCENT = {
  action: "bg-teal-500",
  result: "bg-violet-500",
  property: "bg-amber-500",
  note: "bg-sky-500",
  followUp: "bg-indigo-500",
} as const;

/** انتخاب‌های سریع پیگیری — قانون خودکار (پیش‌فرض) یا روز صریح */
const FOLLOW_MODES: Array<{ value: "auto" | 0 | 1 | 3 | 7; label: string }> = [
  { value: "auto", label: "قانون خودکار" },
  { value: 0, label: "امروز" },
  { value: 1, label: "فردا" },
  { value: 3, label: "۳ روز" },
  { value: 7, label: "۷ روز" },
];

/** حداکثر طول توضیحات — کوتاه و میدانی (یادداشت شرح شرایط، نه نامه) */
const NOTE_MAX = 280;

/** سربرگ بخش — نقطهٔ رنگی متمایزِ بخش + نام کوتاه (بند ۱۰) */
function SectionTitle({ accent, children }: { accent: keyof typeof SECTION_ACCENT; children: React.ReactNode }) {
  return (
    <p className="text-xs font-bold flex items-center gap-1.5">
      <span className={`w-2 h-2 rounded-full ${SECTION_ACCENT[accent]}`} aria-hidden />
      {children}
    </p>
  );
}

export function FollowUpDialog({
  caseView,
  open,
  onOpenChange,
  onSaved,
}: {
  caseView: CaseView | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [kind, setKind] = useState<FollowActionKind>("sms");
  const [result, setResult] = useState<FollowActionResult | null>(null);
  const [followMode, setFollowMode] = useState<"auto" | 0 | 1 | 3 | 7>("auto");
  const [propertyCode, setPropertyCode] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setKind("sms");
      setResult(null);
      setFollowMode("auto");
      setPropertyCode("");
      setNote("");
    }
  }, [open, caseView?.mobile]);

  /** نتیجه برای پیشنهاد/بازدید الزامی است — پیش‌فرض هوشمند: بدون بازخورد */
  useEffect(() => {
    if ((kind === "offer" || kind === "visit") && !result) setResult("no_feedback");
    if (kind === "sms" && result) setResult(null);
  }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const needsProperty = kind === "offer" || kind === "visit";
  const rule = useMemo(() => ruleForAction(kind, result), [kind, result]);
  const submitDisabled = (kind === "offer" || kind === "visit") && !result;

  const submit = async () => {
    if (!caseView || submitDisabled) return;
    setSaving(true);
    try {
      const res = await api<{ ok: boolean; message: string; followUpAt: string | null; nextLabel: string | null }>(
        "/api/customer-follow",
        {
          method: "POST",
          body: {
            op: "action",
            caseMobile: caseView.mobile,
            kind,
            result,
            propertyCode: propertyCode.trim() || null,
            note: note.trim() || null,
            followUpDays: followMode === "auto" ? null : followMode,
          },
        },
      );
      toast({
        title: res.followUpAt ? "اقدام ثبت شد" : "اقدام ثبت شد — پرونده بسته شد",
        description: res.followUpAt ? `پیگیری بعدی: ${res.nextLabel ?? FOLLOW_TYPE_FA.call} — ${res.message}` : undefined,
      });
      onSaved();
      onOpenChange(false);
    } catch (err) {
      const e = err as ApiClientError;
      toast({ title: "ثبت اقدام ناموفق", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  if (!caseView) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent dir="rtl" className="max-w-lg max-h-[92svh] overflow-y-auto">
        <DialogHeader className="text-right space-y-1.5 items-start">
          <DialogTitle className="text-right flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-teal-600" aria-hidden /> ثبت اقدام — {caseView.name ?? caseView.mobile}
          </DialogTitle>
          {/* خلاصهٔ یک‌خطی (دستور ۲ · DIR-CRM-INTELLIGENCE-001) — زمینهٔ مشتری بالای فرم؛
              با هر اقدام تازه خودکار به‌روز می‌شود — صفر تایپ */}
          {caseView.intelligence?.summary && (
            <p
              className="text-[10px] text-muted-foreground leading-4 rounded-md bg-muted/50 border-r-2 border-teal-300 px-1.5 py-1"
              data-testid="summary-line"
            >
              {caseView.intelligence.summary}
            </p>
          )}
        </DialogHeader>

        <div className="space-y-4">
          {/* بند ۵ — اقدام (چیپ‌های لمسی: پیام · پیشنهاد · بازدید · مذاکره) */}
          <div className="space-y-1.5">
            <SectionTitle accent="action">اقدام:</SectionTitle>
            <div className="grid grid-cols-4 gap-2">
              {KIND_OPTIONS.map((k) => {
                const Icon = k.icon;
                const active = kind === k.value;
                return (
                  <button
                    key={k.value}
                    type="button"
                    onClick={() => setKind(k.value)}
                    className={`text-[11px] rounded-xl border p-2.5 flex flex-col items-center gap-1 transition-colors ${active ? "bg-teal-600 text-white border-teal-600 shadow" : "bg-background hover:bg-muted"}`}
                    aria-pressed={active}
                  >
                    <Icon className="w-4 h-4" aria-hidden />
                    {k.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* بند ۶ — نتیجه اقدام (رنگ هر گزینه ثابت است — همان رنگ در کل کاشی) */}
          <div className="space-y-1.5">
            <SectionTitle accent="result">
              نتیجه اقدام:
              {needsProperty && <span className="font-normal text-muted-foreground">(الزامی برای پیشنهاد/بازدید)</span>}
            </SectionTitle>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {RESULT_OPTIONS.map((r) => {
                const active = result === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setResult(active ? null : r)}
                    className={`text-[11px] rounded-lg border px-2.5 py-2 transition-colors ${active ? RESULT_CLASS[r] + " border-current font-bold" : "bg-background hover:bg-muted"}`}
                    aria-pressed={active}
                  >
                    {RESULT_FA[r]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* کدملک (تنها ورودی عددی — اختیاری؛ فقط برای پیشنهاد/بازدید) */}
          {needsProperty && (
            <div className="space-y-1.5">
              <SectionTitle accent="property">کدملک:</SectionTitle>
              <Input
                dir="ltr"
                inputMode="numeric"
                className="text-left"
                placeholder="کدآگهی — اگر از آگهی‌های دفتر است"
                value={propertyCode}
                onChange={(e) => setPropertyCode(e.target.value.replace(/\D/g, "").slice(0, 12))}
              />
            </div>
          )}

          {/* بند ۷ — توضیحات (اختیاری) */}
          <div className="space-y-1.5">
            <SectionTitle accent="note">
              توضیحات: <NotebookPen className="w-3.5 h-3.5 text-sky-600" aria-hidden />
            </SectionTitle>
            <Textarea
              dir="rtl"
              rows={2}
              maxLength={NOTE_MAX}
              className="text-[12px] leading-5 min-h-16 py-1.5"
              placeholder="مثلاً: تعهد پرداخت نقدی پس از فروش خانهٔ فعلی · همراه مادرش بازدید می‌کند · فقط طبقات بالا…"
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, NOTE_MAX))}
            />
            <p className="text-[10px] text-muted-foreground text-left" dir="ltr">
              {faDigits(String(note.length))} / {faDigits(String(NOTE_MAX))}
            </p>
          </div>

          {/* بند ۸ — پیگیری بعدی (قانون خودکار پیش‌فرض) */}
          <div className="space-y-1.5">
            <SectionTitle accent="followUp">پیگیری بعدی:</SectionTitle>
            <div className="grid grid-cols-5 gap-1.5">
              {FOLLOW_MODES.map((m) => {
                const active = followMode === m.value;
                return (
                  <button
                    key={String(m.value)}
                    type="button"
                    onClick={() => setFollowMode(m.value)}
                    className={`text-[10px] rounded-lg border px-1 py-2 transition-colors ${active ? "bg-indigo-600 text-white border-indigo-600 shadow" : "bg-background hover:bg-muted"}`}
                    aria-pressed={active}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
            {/* پیش‌نمایش قاعدهٔ موتور — «هر نتیجه یک اقدام بعدی تولید می‌کند» */}
            <div className="rounded-lg border border-dashed border-indigo-300 bg-indigo-50/60 dark:bg-indigo-950/30 px-3 py-2 text-[11px] leading-5 flex items-start gap-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-indigo-600 mt-0.5 shrink-0" aria-hidden />
              <span>
                {followMode === "auto" ? (
                  rule ? (
                    <>
                      قانون خودکار: <b>{rule.nextLabel}</b> ({FOLLOW_TYPE_FA[rule.type]}) — <b>{faDigits(String(rule.days))}</b> روز بعد.
                    </>
                  ) : (
                    <>قانون خودکار: این نتیجه پرونده را می‌بندد (بدون پیگیری — انصراف).</>
                  )
                ) : (
                  <>پیگیری {followMode === 0 ? "همان امروز" : `${faDigits(String(followMode))} روز بعد`} ثبت می‌شود.</>
                )}
              </span>
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            انصراف
          </Button>
          <Button onClick={() => void submit()} disabled={saving || submitDisabled} className="gap-1.5 bg-gradient-to-l from-teal-600 to-cyan-500 text-white">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Sparkles className="w-4 h-4" aria-hidden />}
            ثبت اقدام
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** دکمهٔ «احیای پرونده» — برای پرونده‌های منصرف/تبدیل‌شده (تاریخچه حفظ می‌شود) */
export function ReopenCaseButton({ caseView, onSaved }: { caseView: CaseView; onSaved: () => void }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const reopen = async () => {
    setBusy(true);
    try {
      await api("/api/customer-follow", {
        method: "POST",
        body: { op: "action", caseMobile: caseView.mobile, kind: "reopen" },
      });
      toast({ title: "پرونده احیا شد", description: "وضعیت به «فعال» برگشت — تاریخچه دست‌نخورده ماند." });
      onSaved();
    } catch (err) {
      const e = err as ApiClientError;
      toast({ title: "احیای پرونده ناموفق", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button size="sm" variant="outline" className="h-8 gap-1 text-[10px]" onClick={() => void reopen()} disabled={busy}>
      {busy ? <Loader2 className="w-3 h-3 animate-spin" aria-hidden /> : null}
      احیای پرونده
    </Button>
  );
}
