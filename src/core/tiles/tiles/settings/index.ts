/**
 * ماژول کاشی «تنظیمات عمومی» — تعریف و ثبت
 * بدون ایجنت (تنظیمات ماهیتاً عمومی‌اند، نه تحلیلی).
 * P6526/الف — نام تازه «تنظیمات عمومی» و جایگاه چهارم صفحه هوم (پیش از داشبورد مدیریتی).
 */

import { defineTile } from "@/core/tiles/tile-contract";
// P6549/۰۳۵-B-ح: بارگذاری تنبل صفحهٔ کاشی (چانک اولیه سبک می‌شود)
import { lazyPage } from "@/core/tiles/lazy-page";
import { tileRegistry } from "@/core/tiles/tile-registry";
import { Settings } from "lucide-react";

export const settingsTile = defineTile({
  id: "settings",
  version: "1.0.0",
  title: "تنظیمات", // PN-038/۲.۴ — نام کوتاه
  tagline: "مدیریت اتصال، دپارتمان‌ها، مغز ملکا و کارهای پس‌زمینه",
  description:
    "تمام تنظیمات سراسری اپلیکیشن: اتصال به سامانه ملک تبریز و دپارتمان‌های جهات، دیوار، اینستاگرام، مغز هوشمند ملکا و کارهای پس‌زمینه پایدار.",
  icon: Settings,
  accent: "settings",
  component: lazyPage(() => import("./SettingsPage")),
  order: 8, // DIR-FF-TILE-003 (دستور مالک ۱۴۰۵/۰۸/۳۰) — ترتیب هشت‌تایی هوم: تنظیمات هشتم
  agent: null,
  settings: [],
});

tileRegistry.register(settingsTile);
