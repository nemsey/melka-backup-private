"use client";

/**
 * TileErrorBoundary — DIR-CRASH-SHIELD-001 · قاب خطای هر کاشی
 * ---------------------------------------------------------------------------
 * ریشهٔ «گاهی برخی از کاشی‌ها در زمان اجرا خطای client-side exception می‌دهند»
 * (دستور مالک ۱۴۰۵/۰۹/۱۵ · رابعاً): خطای رندرِ «یک» کاشی بدون قاب محلی، کل
 * اپ را با صفحهٔ سفید می‌کُشت. این کلاس-مرز خطا در TileShell دور صفحهٔ همان
 * کاشی می‌نشیند ⇒ بیماریِ هر کاشی «محلی» می‌ماند:
 *   · کارت فارسی ظریف در جای همان کاشی (سایر کاشی‌ها و پوسته سالم می‌مانند)؛
 *   · «تلاش دوباره» = remount همان صفحهٔ کاشی (کلید تازه — state اولیه)؛
 *   · «بارگذاری دوباره» = reload کامل صفحه (آخرین پناه)؛
 *   · خطای خام فقط در console — کاربر هرگز پیام خام نمی‌بیند.
 */

import { Component, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { AlertTriangle, RotateCcw, RefreshCw } from "lucide-react";

interface TileErrorBoundaryProps {
  /** شناسه/عنوان کاشی برای پیام شخصی‌شده */
  tileTitle: string;
  children: ReactNode;
}

interface TileErrorBoundaryState {
  error: Error | null;
  /** شمار remount — هر تلاش دوباره کلید تازه (ساخت درخت از نو) */
  attempt: number;
}

export class TileErrorBoundary extends Component<TileErrorBoundaryProps, TileErrorBoundaryState> {
  state: TileErrorBoundaryState = { error: null, attempt: 0 };

  static getDerivedStateFromError(error: Error): Partial<TileErrorBoundaryState> {
    return { error };
  }

  componentDidCatch(error: unknown, info: { componentStack?: string | null }): void {
    // خطای خام + مسیر کانتینر برای اشکال‌زدایی — نه برای کاربر
    console.error("[Melka] خطای کاشی «" + this.props.tileTitle + "»:", error, info?.componentStack ?? "");
  }

  private retry = () => {
    // remount ساخت درخت از نو با کلید تازه — state اولیه، بدون reload کامل
    this.setState((s) => ({ error: null, attempt: s.attempt + 1 }));
  };

  render(): ReactNode {
    if (this.state.error) {
      return (
        <Card className="border-destructive/25" data-testid="tile-error-boundary" dir="rtl">
          <CardContent className="p-6 space-y-3 text-center">
            <div className="mx-auto w-12 h-12 rounded-xl bg-destructive/10 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-destructive" aria-hidden />
            </div>
            <p className="text-sm font-extrabold">کاشی «{this.props.tileTitle}» با خطای داخلی روبه‌رو شد</p>
            <p className="text-xs text-muted-foreground leading-relaxed max-w-md mx-auto">
              سایر بخش‌های سامانه سالم‌اند. یک تلاش دوباره معمولاً کافی است؛ دادهٔ ثبت‌شدهٔ شما امن است.
            </p>
            <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
              <Button size="sm" className="gap-1.5" onClick={this.retry}>
                <RotateCcw className="w-3.5 h-3.5" aria-hidden /> تلاش دوباره
              </Button>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => window.location.reload()}>
                <RefreshCw className="w-3.5 h-3.5" aria-hidden /> بارگذاری دوباره
              </Button>
            </div>
          </CardContent>
        </Card>
      );
    }
    return (
      <div key={this.state.attempt === 0 ? "tile-first" : `tile-retry-${this.state.attempt}`}>
        {this.props.children}
      </div>
    );
  }
}
