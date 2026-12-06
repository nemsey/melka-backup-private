"use client";

/**
 * global-error.tsx — DIR-CRASH-SHIELD-001 · آخرین خط دفاع (روت html)
 * ---------------------------------------------------------------------------
 * وقتی خود root layout بیمار شود، Next به این قاب پناه می‌برد. جوابِ
 * پیش‌فرض همان پیام سفید انگلیسی «Application error: a client-side exception
 * has occurred» بود (دستور مالک ۱۴۰۵/۰۹/۱۵ · رابعاً — ریشهٔی برای همیشه).
 * اینجا حتی در این بدترین حالت: نمای فارسی + دو دکمه (بارگذاری دوباره /
 * پاک‌سازی نشست و ورود مجدد) — html/body خودش را رندر می‌کند.
 * ⚠ global-error جایگزین کل <html> است — استایل‌های global اینجا در دسترس نیستند؛
 * فقط استایل درون‌خطیِ حداقلیِ خوانا (خودِ ریشهٔ RTL).
 */

import { useEffect } from "react";

export default function MelkaGlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[Melka] خطای کلان (global-error boundary):", error);
  }, [error]);

  return (
    <html lang="fa" dir="rtl">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f7fafb",
          fontFamily: "Vazirmatn, system-ui, sans-serif",
          color: "#143c42",
          padding: "16px",
        }}
      >
        <div
          style={{
            maxWidth: "420px",
            width: "100%",
            border: "1px solid rgba(220, 38, 38, 0.25)",
            borderRadius: "16px",
            padding: "24px",
            textAlign: "center",
            background: "#fff",
            boxShadow: "0 10px 30px rgba(0, 0, 0, 0.06)",
          }}
        >
          <div
            style={{
              width: "52px",
              height: "52px",
              margin: "0 auto 12px",
              borderRadius: "14px",
              background: "rgba(220, 38, 38, 0.08)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "24px",
            }}
          >
            ⚠
          </div>
          <h1 style={{ fontSize: "18px", fontWeight: 800, margin: "0 0 8px" }}>خطای غیرمنتظرهٔ سامانه</h1>
          <p style={{ fontSize: "13px", opacity: 0.75, lineHeight: 1.9, margin: "0 0 16px" }}>
            سامانه ملکا با خطای داخلی روبه‌رو شد. داده‌های شما امن است؛ بارگذاری دوباره
            معمولاً کافی است.
          </p>
          <div style={{ display: "flex", gap: "8px", justifyContent: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                padding: "9px 18px",
                borderRadius: "10px",
                border: "0",
                background: "linear-gradient(90deg, #0d9488, #06b6d4)",
                color: "#fff",
                fontWeight: 700,
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              تلاش دوباره
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: "9px 18px",
                borderRadius: "10px",
                border: "1px solid rgba(20, 60, 66, 0.2)",
                background: "transparent",
                color: "#143c42",
                fontWeight: 700,
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              بارگذاری دوباره
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  window.localStorage.removeItem("melka-app-state");
                } catch {
                  /* best-effort */
                }
                window.location.href = "/";
              }}
              style={{
                padding: "9px 18px",
                borderRadius: "10px",
                border: "0",
                background: "transparent",
                color: "#8a5a0b",
                fontWeight: 700,
                fontSize: "13px",
                cursor: "pointer",
              }}
            >
              پاک‌سازی نشست و ورود مجدد
            </button>
          </div>
          {error?.digest ? (
            <p style={{ fontSize: 10, opacity: 0.6, marginTop: 12 }} dir="ltr">
              digest: {error.digest}
            </p>
          ) : null}
        </div>
      </body>
    </html>
  );
}
