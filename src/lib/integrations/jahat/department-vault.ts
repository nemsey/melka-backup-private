/**
 * خزانهٔ اعتبارنامهٔ دپارتمان‌های جهات — PN-084 (DIR-OWNER-EXTRACTION-SUPREME · «دستور ۱»)
 * ---------------------------------------------------------------------------
 * حکم شورا (۱۴۰۵/۰۹/۲۳): «فرم تنظیمات پیشرفته: در صفحهٔ تنظیمات → دپارتمان‌ها، فرم کامل
 * برای ورود اطلاعات (موبایل + رمز عبور برای کلانشهر/رویال‌ملک، و توکن برای آذرملک) بسازید؛
 * ذخیره‌سازی امن: در جدول DepartmentCredential با رمزنگاری AES-256؛ پشتیبان env».
 *
 * معماری (عین الگوی ARM Vault — lib/auth/crypto):
 *   · راز (رمز عبور / توکن authorization) هرگز متن‌ساده در DB نمی‌نشیند — فقط
 *     AES-256-GCM با کلید مشتق‌شده از MELK_TOKEN_KEY (دامنه‌جداشده: dept-cred-enc).
 *   · موبایل حساب (username) حساس نیست — برای بازنمایی فرم متن‌ساده می‌ماند.
 *   · قانون ۱۸ (انسان‌محوری): خطای 401/403 → lastStatus="auth_failed" + هشدار پنل
 *     تنظیمات و درخواست ورود دوبارهٔ اعتبارنامه از مالک — هرگز توقف کل خط.
 *   · قانون ۸: AES-256-GCM (همان استاندارد رمزنگاری توکن‌های ARM).
 *   · هرگز راز رمزگشایی‌شده به API/UI برمی‌گردد — فقط وضعیت ماسک‌شده.
 */

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import type { PrismaClient } from "@prisma/client";
import { melkTokenSecret } from "@/lib/auth/crypto";
import { JAHAT_DEPARTMENT_KEYS, getJahatDepartment, type JahatDepartment } from "./departments";
import { normalizeOwnerMobile } from "./owner-registry";

/* ═══════════════════════════ رمزنگاری دامنه‌جداشده (AES-256-GCM) ═══════════════════════════ */

/** کلید ۳۲ بایتی پایدار از راز مشترک — دامنهٔ مستقل از توکن‌های ARM */
function deptVaultKey(): Buffer {
  const secret = melkTokenSecret();
  if (!secret) {
    throw new Error(
      "[dept-vault:fail-fast] MELK_TOKEN_KEY تنظیم نشده است — ذخیرهٔ امن اعتبارنامهٔ دپارتمان‌ها ممکن نیست. " +
        "برای محیط توسعه: .env.local؛ برای production: متغیر محیطی سرور.",
    );
  }
  return createHash("sha256").update(`dept-cred-enc:${secret}`, "utf8").digest();
}

/** رمزنگاری راز دپارتمان — خروجی base64(iv + tag + ciphertext) عین encryptSecret */
export function encryptDepartmentSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deptVaultKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64");
}

/** رمزگشایی خروجی encryptDepartmentSecret — نامعتبر = null (صادقانه، نه خطا) */
export function decryptDepartmentSecret(payload: string | null | undefined): string | null {
  if (!payload) return null;
  try {
    const buf = Buffer.from(payload, "base64");
    if (buf.length < 29) return null; // 12 iv + 16 tag + حداقل ۱ بایت
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const data = buf.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", deptVaultKey(), iv);
    decipher.setAuthTag(tag);
    const dec = Buffer.concat([decipher.update(data), decipher.final()]);
    return dec.toString("utf8");
  } catch {
    return null;
  }
}

/* ═══════════════════════════ ورودی/خروجی خزانه ═══════════════════════════ */

/** ورودی فرم تنظیمات — یک دپارتمان (راز فقط در حافظهٔ درخواست؛ پس از رمزنگاری ریست می‌شود) */
export interface DepartmentCredentialInput {
  /** موبایل حساب مدیر دپارتمان (کلانشهر/رویال‌ملک) */
  username?: string;
  /** رمز عبور حساب (مسیر password) */
  password?: string;
  /** کد یک‌بارمصرف پیامکی (مسیر OTP — اختیاری به‌جای رمز) */
  code?: string;
  /** توکن آمادهٔ authorization (ویژهٔ آذرملک v1 — از پنل پلتفرم) */
  token?: string;
}

/** راز حل‌شدهٔ خزانه برای موتور استخراج — هرگز به UI برنمی‌گردد */
export interface ResolvedDepartmentSecret {
  username: string;
  secret: string;
  secretKind: "password" | "otp" | "token";
}

/** نمای ماسک‌شدهٔ ردیف خزانه — برای GET فرم تنظیمات (بدون هیچ راز) */
export interface DepartmentCredentialView {
  key: string;
  fa: string;
  dialect: string;
  configured: boolean;
  username: string | null;
  secretKind: string | null;
  /** ماسک: «••••…۶ حرف آخر» فقط برای اطمینان چشمی مالک — راز کامل هرگز */
  secretMask: string | null;
  loginMode: string | null;
  lastStatus: string | null;
  lastError: string | null;
  lastLoginAt: string | null;
  updatedAt: string | null;
}

/** اعتباربخی اعتبارنامهٔ دپارتمان — خطای فارسی صریح برای فرم */
export function validateDepartmentCredentialInput(
  dept: JahatDepartment,
  input: DepartmentCredentialInput,
): string | null {
  const username = (input.username ?? "").trim();
  const password = (input.password ?? "").trim();
  const code = (input.code ?? "").trim();
  const token = (input.token ?? "").trim();
  if (dept.dialect === "v1-client") {
    // آذرملک v1 — مسیر REST ورود ندارد؛ توکن authorization از پنل پلتفرم
    if (!token) return "آذرملک (لهجهٔ v1) مسیر REST ورود ندارد — «توکن authorization» از پنل پلتفرم (app.jahatcrm.ir) لازم است.";
    if (token.length < 20) return "توکن authorization خیلی کوتاه است — مقدار کامل هدر Authorization را از پنل بدهید.";
    return null;
  }
  // v2 (کلانشهر/رویال‌ملک) — موبایل + (رمز | کد یک‌بارمصرف)
  if (normalizeOwnerMobile(username) === null) {
    return "موبایل حساب مدیر دپارتمان باید ۱۱ رقمی (۰۹…) باشد.";
  }
  if (!password && !code) return "رمز عبور حساب (یا کد یک‌بارمصرف پیامکی) لازم است.";
  return null;
}

/* ═══════════════════════════ عملیات خزانه (CRUD) ═══════════════════════════ */

/** ذخیرهٔ امن اعتبارنامهٔ یک دپارتمان — راز AES-256-GCM رمزنگاری می‌شود و upsert می‌شود */
export async function saveDepartmentCredential(
  dbParam: PrismaClient | null,
  deptKey: string,
  input: DepartmentCredentialInput,
): Promise<DepartmentCredentialView | null> {
  const db = (dbParam ?? (await import("@/lib/db")).db) as PrismaClient;
  const dept = getJahatDepartment(deptKey);
  if (!dept) throw new Error(`دپارتمان نامعتبر: ${deptKey}`);
  const invalid = validateDepartmentCredentialInput(dept, input);
  if (invalid) throw new Error(invalid);

  // راز مؤثر: توکن > رمز > کد — عین اولویت موتور
  const username = (input.username ?? "").trim();
  const password = (input.password ?? "").trim();
  const code = (input.code ?? "").trim();
  const token = (input.token ?? "").trim();
  let secret: string;
  let secretKind: "password" | "otp" | "token";
  if (token) {
    secret = token;
    secretKind = "token";
  } else if (password) {
    secret = password;
    secretKind = "password";
  } else {
    secret = code;
    secretKind = "otp";
  }

  await db.departmentCredential.upsert({
    where: { department: dept.key },
    create: {
      department: dept.key,
      username: username || null,
      encSecret: encryptDepartmentSecret(secret),
      secretKind,
      lastStatus: "never_run",
    },
    update: {
      username: username || null,
      encSecret: encryptDepartmentSecret(secret),
      secretKind,
      // اعتبارنامهٔ تازه = چرخهٔ احراز تازه — وضعیت قبلی (auth_failed) پاک می‌شود
      lastStatus: "never_run",
      lastError: null,
    },
  });
  return await readDepartmentCredentialView(db, dept.key);
}

/** خواندن راز حل‌شدهٔ خزانه (فقط برای موتور استخراج — هرگز UI) */
export async function readDepartmentSecret(
  dbParam: PrismaClient | null,
  deptKey: string,
): Promise<ResolvedDepartmentSecret | null> {
  const db = (dbParam ?? (await import("@/lib/db")).db) as PrismaClient;
  const dept = getJahatDepartment(deptKey);
  if (!dept) return null;
  const row = await db.departmentCredential.findUnique({ where: { department: dept.key } }).catch(() => null);
  if (!row) return null;
  const secret = decryptDepartmentSecret(row.encSecret);
  if (!secret) return null; // رمزگشایی ناموفق (کلید عوض شده؟) — صادقانه تهی
  return {
    username: row.username ?? "-",
    secret,
    secretKind: (row.secretKind as "password" | "otp" | "token") ?? "password",
  };
}

/** نمای ماسک‌شدهٔ یک دپارتمان (فرم تنظیمات) */
async function readDepartmentCredentialView(
  db: PrismaClient,
  deptKey: string,
): Promise<DepartmentCredentialView | null> {
  const dept = getJahatDepartment(deptKey);
  if (!dept) return null;
  const row = await db.departmentCredential.findUnique({ where: { department: dept.key } }).catch(() => null);
  if (!row) {
    return {
      key: dept.key,
      fa: dept.fa,
      dialect: dept.dialect,
      configured: false,
      username: null,
      secretKind: null,
      secretMask: null,
      loginMode: null,
      lastStatus: null,
      lastError: null,
      lastLoginAt: null,
      updatedAt: null,
    };
  }
  // ماسک چشمی: فقط ۳ حرف آخر راز — راز کامل هرگز بیرون نمی‌رود
  const secret = decryptDepartmentSecret(row.encSecret);
  const secretMask = secret ? `••••••${secret.slice(-3)}` : null;
  return {
    key: dept.key,
    fa: dept.fa,
    dialect: dept.dialect,
    configured: true,
    username: row.username,
    secretKind: row.secretKind,
    secretMask,
    loginMode: row.loginMode,
    lastStatus: row.lastStatus,
    lastError: row.lastError,
    lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** نمای ماسک‌شدهٔ هر سه دپارتمان — GET فرم تنظیمات */
export async function listDepartmentCredentialViews(
  dbParam: PrismaClient | null,
): Promise<DepartmentCredentialView[]> {
  const db = (dbParam ?? (await import("@/lib/db")).db) as PrismaClient;
  const out: DepartmentCredentialView[] = [];
  for (const key of JAHAT_DEPARTMENT_KEYS) {
    const view = await readDepartmentCredentialView(db, key);
    if (view) out.push(view);
  }
  return out;
}

/** حذف اعتبارنامهٔ یک دپارتمان از خزانه */
export async function deleteDepartmentCredential(
  dbParam: PrismaClient | null,
  deptKey: string,
): Promise<boolean> {
  const db = (dbParam ?? (await import("@/lib/db")).db) as PrismaClient;
  const dept = getJahatDepartment(deptKey);
  if (!dept) return false;
  const existing = await db.departmentCredential.findUnique({ where: { department: dept.key } }).catch(() => null);
  if (!existing) return false;
  await db.departmentCredential.delete({ where: { department: dept.key } });
  return true;
}

/** قانون ۱۸ — ثبت نتیجهٔ احراز روی ردیف خزانه (ok | auth_failed) + مود ورود */
export async function markDepartmentCredentialStatus(
  dbParam: PrismaClient | null,
  deptKey: string,
  status: "ok" | "auth_failed",
  error: string | null,
  loginMode: string | null,
): Promise<void> {
  const db = (dbParam ?? (await import("@/lib/db")).db) as PrismaClient;
  await db.departmentCredential
    .update({
      where: { department: deptKey },
      data: {
        lastStatus: status,
        lastError: error,
        ...(status === "ok" ? { lastLoginAt: new Date() } : {}),
        ...(loginMode !== null ? { loginMode } : {}),
      },
    })
    .catch(() => undefined); // ردیف نبود = خزانه خالی — بی‌صدا (env مسیر اصلی است)
}
