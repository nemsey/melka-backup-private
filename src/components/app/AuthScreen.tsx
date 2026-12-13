"use client";

/**
 * صفحه ورود — DIR-MASTER-TOUCH (ثالثاً · ۱۴۰۵/۱۰/۰۱): تنها کلید ملکا، کد مدیر مالک است
 * ---------------------------------------------------------------------------
 * «جهت ورود به ملکا فقط کدمستر مالک (80211186) در env ثبت کن و تنها کاربر
 * ملکا مالک خواهد بود لذا کلید ورود به ملکا فقط کدمستر مالک می‌باشد.»
 *
 * تغییرات این حکم:
 *   · مسیر ورود کارشناس (کد پرسنلی + پیامک) از UI حذف شد — AuthScreen فقط
 *     فرم «کد مدیر (مالک سامانه)» را نشان می‌دهد؛ صفحهٔ OTP حذف شد.
 *   · روت‌های پرسنلی/مهمان (/api/auth/request-otp · verify-otp · personnel-login ·
 *     guest-login · guest-request-otp) در سرور با گارد «مالک-تنها» بسته شدند.
 *   · MASTER_ACCESS_CODE = 80211186 در env امن سرور (تنها کلید ورود).
 *
 * ورودی رقم فارسی/عربی را به لاتین تبدیل می‌کند (عین الگوی سابق).
 */

import { useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Loader2, ShieldCheck, Building2 } from "lucide-react";
import { api, ApiClientError } from "@/lib/client/api";
import { useAppStore } from "@/lib/client/store";
import { enDigits } from "@/lib/format";

export function AuthScreen() {
  const { toast } = useToast();
  const login = useAppStore((s) => s.login);

  const [masterCode, setMasterCode] = useState("");
  const [loading, setLoading] = useState(false);

  const submitMaster = useCallback(async () => {
    const code = enDigits(masterCode).trim();
    if (!/^\d{8}$/.test(code)) {
      toast({ title: "کد مدیر نامعتبر", description: "کد مدیر باید ۸ رقم باشد.", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const res = await api<{ ok: boolean; token: string; user: { personnelCode: string; displayName: string; role: "OWNER" | "CONSULTANT"; expiresAt: string } }>(
        "/api/auth/master-login",
        { method: "POST", body: { masterCode: code }, auth: false }
      );
      await login(res.token, res.user);
      toast({ title: `خوش آمدید، ${res.user.displayName}`, description: "ورود مدیر با موفقیت انجام شد." });
    } catch (err) {
      const e = err as ApiClientError;
      toast({ title: "ورود مدیر ناموفق", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [masterCode, login, toast]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6">
      <main className="w-full max-w-md">
        {/* برندینگ */}
        <div className="flex flex-col items-center mb-8 text-center">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-sec-login-700 via-sec-login-500 to-sec-login-500 flex items-center justify-center shadow-xl shadow-sec-login-500/30 ring-8 ring-primary/10 mb-4 tile-pop">
            <Building2 className="w-10 h-10 text-white" aria-hidden />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight brand-gradient-text">اکوسیستم هوشمند ملک ایران</h1>
          <p className="text-xs font-bold text-primary mt-1">ملکا</p>
          <p className="text-muted-foreground mt-2 text-sm sm:text-base leading-relaxed">
            ملکا — مادر اکوسیستم هوشمند دپارتمان‌های املاک ایران
          </p>
        </div>

        <Card className="tile-pop border-border/60 shadow-xl shadow-black/5">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-lg">ورود مالک سامانه</CardTitle>
              <Badge variant="outline" className="gap-1">
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden /> دسترسی کامل
              </Badge>
            </div>
            <CardDescription>
              مالک سامانه با کد یکتای مدیر، بدون پیامک وارد می‌شود — تنها کاربرِ ملکا، مالک است.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void submitMaster();
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="masterCode">کد مدیر (۸ رقم)</Label>
                <Input
                  id="masterCode"
                  inputMode="numeric"
                  type="password"
                  dir="ltr"
                  className="text-center text-lg tracking-widest font-medium"
                  value={masterCode}
                  onChange={(e) => setMasterCode(e.target.value.replace(/[^\d۰-۹٠-٩]/g, ""))}
                  disabled={loading}
                  aria-describedby="masterCodeHint"
                  autoFocus
                />
                <p id="masterCodeHint" className="text-xs text-muted-foreground">
                  این کد فقط در اختیار مالک سامانه است و به‌صورت امن (مقایسهٔ زمان-ثابت) بررسی می‌شود.
                </p>
              </div>
              <Button type="submit" className="w-full h-12 text-base font-bold" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" aria-hidden /> در حال بررسی…
                  </>
                ) : (
                  "ورود به ملکا"
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground mt-6">
          مالک و برنامه‌نویس و طراح: سید نعمت اله سیدی
        </p>
      </main>
    </div>
  );
}
