"use client";

/**
 * CustomerLogDialog — DIR-CUST-LOG-001 · دیالوگ «ثبت» ستون ثبت فهرست درخواست
 * ---------------------------------------------------------------------------
 * سه گزینهٔ پیش‌فرض (پیشنهاد/مذاکره/بازدید — پیش‌فرض: پیشنهاد) +
 * تاریخ شمسی (انتخاب‌گر جلالی — خودکار امروز) + ساعت (خودکار اکنون تهران) +
 * ورودی کدملک (آزاد — بدون هیچ اعتبارسنجی دیتابیسی؛ هر کدی پذیرفته می‌شود،
 * حتی کدهای موجود در سامانه ملک تبریز که هنوز در دیتابیس ملکا نیستند — اصلاح اولاً) +
 * توضیحات اختیاری + دکمهٔ ثبت.
 *
 * ذخیره: POST /api/customer-log (فوری و محلی — صفر وابستگی به ARM/رله) →
 * «نوشتن دوبل»: هم ستون ثبت همان ردیف فهرست (به‌روزرسانی state ردیف) و هم
 * کاشی هوشمند مدیریت مشتری (خط زمانی همان کددرخواست) از یک منبع واحد.
 */

import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { JalaliDatePicker } from "@/components/ui/jalali-date-picker";
import { useToast } from "@/hooks/use-toast";
import { Loader2, ClipboardCheck, Info } from "lucide-react";
import { api, ApiClientError } from "@/lib/client/api";
import { faDigits, isoToJalaliString, tehranParts } from "@/lib/jalali";
import { faNumber } from "@/lib/format";
import { CUST_LOG_ACTIONS, CUST_LOG_DEFAULT_ACTION, type CustLogAction, type CustLogEntry } from "@/lib/request/customer-log-types";

/** ردیف مینیمال فهرست درخواست — فقط آنچه دیالوگ لازم دارد */
export interface CustomerLogRow {
  id: string;
  requestCode: string | null;
  customerName: string | null;
  customerMobile: string | null;
  custLogCount?: number;
  custLogLatest?: { action: CustLogAction; date: string | null; hour: string | null; propertyCode: string | null; createdAt: string } | null;
}

/** حالت بازشدن دیالوگ — ردیف + شمار ثبت‌های فعلی */
export interface CustomerLogTarget {
  row: CustomerLogRow;
}

export function CustomerLogDialog({
  target,
  open,
  onOpenChange,
  onSaved,
}: {
  target: CustomerLogTarget | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** پس از ثبت موفق — ردیف فهرست همان‌جا تازه می‌شود (نمای اول نوشتن دوبل) */
  onSaved: (entry: CustLogEntry) => void;
}) {
  const { toast } = useToast();
  const [action, setAction] = useState<CustLogAction>(CUST_LOG_DEFAULT_ACTION);
  const [dateIso, setDateIso] = useState("");
  const [hour, setHour] = useState("");
  const [propertyCode, setPropertyCode] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  // هر بار باز شدن: سه گزینهٔ پیش‌فرض + تاریخ/ساعت شمسیِ «اکنون» (قابل ویرایش)
  useEffect(() => {
    if (open) {
      setAction(CUST_LOG_DEFAULT_ACTION);
      setPropertyCode("");
      setNote("");
      const now = new Date();
      const p = tehranParts(now);
      const pad = (n: number) => String(n).padStart(2, "0");
      setDateIso(`${p.y}-${pad(p.m)}-${pad(p.d)}`);
      setHour(`${pad(p.hh)}:${pad(p.mm)}`);
    }
  }, [open, target?.row.id]);

  const latest = target?.row.custLogLatest ?? null;
  const count = target?.row.custLogCount ?? 0;

  const submit = async () => {
    if (!target) return;
    const code = propertyCode.trim();
    if (!code) {
      toast({
        title: "کدملک الزامی است",
        description: "هر کدملکی پذیرفته می‌شود — حتی اگر فعلاً در دیتابیس ملکا نباشد (بدون اعتبارسنجی).",
        variant: "destructive",
      });
      return;
    }
    setSaving(true);
    try {
      const res = await api<{ ok: boolean; entry: CustLogEntry; message: string }>("/api/customer-log", {
        method: "POST",
        body: {
          requestId: target.row.id,
          action,
          date: dateIso || null,
          hour: hour || null,
          propertyCode: code,
          note: note.trim() || null,
        },
      });
      toast({ title: "ثبت شد", description: res.message });
      onSaved(res.entry);
      onOpenChange(false);
    } catch (err) {
      const e = err as ApiClientError;
      toast({ title: "ثبت ناموفق", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  if (!target) return null;
  const row = target.row;

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent dir="rtl" className="max-w-md max-h-[92svh] overflow-y-auto">
        <DialogHeader className="text-right space-y-1.5 items-start">
          <DialogTitle className="text-right flex items-center gap-2 text-base">
            <ClipboardCheck className="w-5 h-5 text-sec-mgmt-700" aria-hidden /> ثبت برای کد درخواست {faDigits(row.requestCode ?? "—")}
          </DialogTitle>
          <DialogDescription className="text-right leading-relaxed text-xs">
            {row.customerName ?? "متقاضی"} — ثبت فوری و محلی؛ هم در ستون ثبت همین ردیف و هم در کاشی «مدیریت مشتری» ظاهر می‌شود.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3.5">
          {/* سه گزینهٔ پیش‌فرض — پیش‌فرض: پیشنهاد */}
          <div className="space-y-1.5">
            <Label className="text-xs font-bold">نوع ثبت</Label>
            <div className="grid grid-cols-3 gap-2">
              {CUST_LOG_ACTIONS.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setAction(a)}
                  aria-pressed={action === a}
                  className={`text-xs rounded-xl border p-2.5 text-center transition-colors ${action === a ? "bg-sec-mgmt-700 text-white border-sec-mgmt-700 shadow" : "bg-background hover:bg-muted"}`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>

          {/* تاریخ شمسی + ساعت — خودکار اکنون، قابل ویرایش */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs">تاریخ شمسی</Label>
              <JalaliDatePicker value={dateIso} onChange={(iso) => setDateIso(iso)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">ساعت</Label>
              <Input
                dir="ltr"
                inputMode="numeric"
                className="text-left"
                placeholder="14:30"
                value={hour}
                onChange={(e) => setHour(e.target.value.replace(/[^\d:]/g, "").slice(0, 5))}
              />
            </div>
          </div>

          {/* کدملک — آزاد؛ بدون اعتبارسنجی دیتابیسی (اصلاح اولاً) */}
          <div className="space-y-1.5">
            <Label className="text-xs flex items-center gap-1">
              کدملک <b className="text-rose-600">*</b>
            </Label>
            <Input
              dir="ltr"
              inputMode="numeric"
              className="text-left font-mono"
              placeholder="مثلاً ۵۹۹۵۶"
              value={propertyCode}
              onChange={(e) => setPropertyCode(e.target.value.replace(/\D/g, "").slice(0, 12))}
            />
            <p className="text-[9.5px] text-muted-foreground leading-4 flex items-start gap-1">
              <Info className="w-3 h-3 mt-0.5 shrink-0" aria-hidden />
              هر کدملکی پذیرفته می‌شود — حتی اگر فعلاً در دیتابیس ملکا بروزرسانی نشده باشد؛ اطلاعات آن در کاشی مدیریت مشتری پس از بروزرسانی فهرست آگهی خودکار تکمیل می‌شود.
            </p>
          </div>

          {/* توضیحات اختیاری */}
          <div className="space-y-1.5">
            <Label className="text-xs">(اختیاری) توضیحات</Label>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="یادداشت کوتاه همین ثبت…" />
          </div>

          {/* آخرین ثبت همین ردیف — شاهد سریع بدون پیچیدگی */}
          {count > 0 && latest && (
            <div className="rounded-lg border bg-muted/30 px-3 py-2 text-[11px] leading-5 flex items-center gap-2 flex-wrap">
              <Badge variant="secondary" className="text-[10px] border-0">{latest.action}</Badge>
              <span className="text-muted-foreground">
                آخرین ثبت: {isoToJalaliString(latest.date ?? latest.createdAt)}{latest.hour ? ` ساعت ${faDigits(latest.hour)}` : ""}
                {latest.propertyCode ? ` · کدملک ${faDigits(latest.propertyCode)}` : ""}
              </span>
              <Badge variant="outline" className="ms-auto text-[9px] tabular-nums">{faNumber(count)} ثبت</Badge>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>انصراف</Button>
          <Button onClick={() => void submit()} disabled={saving} className="gap-1.5 bg-sec-mgmt-700 hover:bg-sec-mgmt-700 text-white">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <ClipboardCheck className="w-4 h-4" aria-hidden />}
            ثبت
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
