/**
 * DIR-TRUST-CHARTER-001 — گاردهای دائمی چارتر حاکمیتی ملکا (حکم شورا · ۱۴۰۵/۱۰/۱۱)
 * ---------------------------------------------------------------------------
 * «صاحبان شش دپارتمان (MTB · KSH · RLM · AZM · ASH · MKT) در ازای اعطای مجوز،
 * سهامدار ملکا و عضو شورای متخصصین شده‌اند.»
 *
 * گاردها (آفلاین — قانون ۷):
 *   ۱) ماژول شورا — ثابت‌ها + isCouncilAuthorizedDepartment (fall-back کانونی)
 *   ۲) اسکیمای رجیستری — چهار فیلد مالکیتی/شورایی (هر دو اسکیما)
 *   ۳) مهاجرت شاهد + DDL
 *   ۴) بذر ارکستراتور — CHARTER_SEED_FIELDS برای شش کد
 *   ۵) کانکتور ASH — مسیر عمومی چارتر (اقدام ۴) به‌جای توقف auth_required
 *   ۶) کانکتور MKT — مسیر عمومی چارتر (اقدام ۴)
 *   ۷) موتور کشف جهات — پیام چارتر-آگاه (صداقت قانون ۱۶ پابرجا)
 *   ۸) سند چارتر + بخش AGENTS.md + AGENTS.md بخش ۱۰ (خزانهٔ دارایی)
 *   ۹) نگهبان production — ensure_asset_vault سیم‌کشی شده
 */

import { describe, test, expect } from "bun:test";
import { readFileSync, existsSync } from "node:fs";
import {
  CHARTER_ID,
  CHARTER_AUTH_STATUS,
  CHARTER_COUNCIL_CODES,
  CHARTER_EFFECTIVE_DATE,
  isCouncilAuthorizedDepartment,
} from "../src/lib/integrations/council-charter";

const SCHEMA = readFileSync("prisma/schema.prisma", "utf8");
const SCHEMA_PG = readFileSync("prisma/schema.postgres.prisma", "utf8");
const ORCHESTRATOR = readFileSync("src/lib/integrations/jahat/orchestrator.ts", "utf8");
const ASH_CONNECTOR = readFileSync("src/lib/integrations/ashyaneh/ashyaneh-connector.ts", "utf8");
const MKT_CONNECTOR = readFileSync("src/lib/integrations/melketun/mkt-connector.ts", "utf8");
const OWNER_DISCOVERY = readFileSync("src/lib/integrations/jahat/owner-discovery.ts", "utf8");
const WATCHDOG = readFileSync("scripts/prod-watchdog.sh", "utf8");
const ASSET_VAULT = readFileSync("scripts/pn054/asset-vault.sh", "utf8");
const AGENTS = readFileSync("AGENTS.md", "utf8");

describe("DIR-TRUST-CHARTER-001 · چارتر حاکمیتی ملکا", () => {
  test("۱) ماژول شورا — شناسه/پرچم/شش کد + تاریخ اعتبار", () => {
    expect(CHARTER_ID).toBe("DIR-TRUST-CHARTER-001");
    expect(CHARTER_AUTH_STATUS).toBe("owner_shareholder_council_member");
    for (const code of ["MTB", "KSH", "RLM", "AZM", "ASH", "MKT"]) {
      expect(CHARTER_COUNCIL_CODES.has(code)).toBe(true);
    }
    expect(CHARTER_COUNCIL_CODES.has("XYZ")).toBe(false);
    expect(CHARTER_EFFECTIVE_DATE.getUTCFullYear()).toBe(2027);
  });

  test("۲) isCouncilAuthorizedDepartment — fall-back صادقانه بدون رجیستری (قانون ۱۸)", async () => {
    expect(await isCouncilAuthorizedDepartment(null, "ASH")).toBe(true);
    expect(await isCouncilAuthorizedDepartment(null, "mkt")).toBe(true); // نرمال‌سازی حروف
    expect(await isCouncilAuthorizedDepartment(null, "XYZ")).toBe(false);
    expect(await isCouncilAuthorizedDepartment(null, "")).toBe(false);
  });

  test("۳) اسکیمای DepartmentRegistry — چهار فیلد مالکیتی/شورایی (هر دو اسکیما)", () => {
    for (const schema of [SCHEMA, SCHEMA_PG]) {
      expect(schema).toContain("shareholderSince");
      expect(schema).toContain("councilMemberSince");
      expect(schema).toContain("equityPercentage");
      expect(schema).toContain("authorizationStatus");
    }
  });

  test("۴) مهاجرت شاهد — SQL افزودنی + پرچم شش دپارتمان", () => {
    const dir = "prisma/migrations/20261224_dir_trust_charter_001_equity_fields";
    expect(existsSync(`${dir}/migration.sql`)).toBe(true);
    expect(existsSync(`${dir}/migration_label.json`)).toBe(true);
    const sql = readFileSync(`${dir}/migration.sql`, "utf8");
    expect(sql).toContain('ADD COLUMN "authorizationStatus"');
    expect(sql).toContain("'owner_shareholder_council_member'");
    for (const code of ["MTB", "KSH", "RLM", "AZM", "ASH", "MKT"]) {
      expect(sql).toContain(`'${code}'`);
    }
  });

  test("۵) بذر ارکستراتور — CHARTER_SEED_FIELDS برای گره‌های سهامدار", () => {
    expect(ORCHESTRATOR).toContain("CHARTER_SEED_FIELDS");
    expect(ORCHESTRATOR).toContain('authorizationStatus: "owner_shareholder_council_member"');
    expect(ORCHESTRATOR).toContain("shareholderSince");
    expect(ORCHESTRATOR).toContain("councilMemberSince");
    // فیلدها در readActiveDepartments هم منتقل می‌شوند
    expect(ORCHESTRATOR).toContain("authorizationStatus: r.authorizationStatus ?? null");
  });

  test("۶) کانکتور ASH — اقدام ۴: مسیر عمومی چارتر پیش از auth_required (هر دو دروازه)", () => {
    expect(ASH_CONNECTOR).toContain("runAshPublicSiteFallback");
    expect(ASH_CONNECTOR).toContain('isCouncilAuthorizedDepartment(db, "ASH")');
    expect(ASH_CONNECTOR).toContain("crawlAshyanehListings");
    expect(ASH_CONNECTOR).toContain("crawlAshyanehAdvisors");
    // هر دو دروازه (خزانه غایب + سشن مرده) مسیر عمومی را می‌آزمایند
    const gates = ASH_CONNECTOR.split("isCouncilAuthorizedDepartment(db, \"ASH\")").length - 1;
    expect(gates).toBeGreaterThanOrEqual(2);
  });

  test("۷) کانکتور MKT — اقدام ۴: خزش عمومی melketun.com در فقدان اعتبارنامه", () => {
    expect(MKT_CONNECTOR).toContain('isCouncilAuthorizedDepartment(db, "MKT")');
    expect(MKT_CONNECTOR).toContain("crawlMktPublicSite");
    expect(MKT_CONNECTOR).toContain("withDetails: false");
  });

  test("۸) موتور کشف جهات — پیام چارتر-آگاه؛ صداقت قانون ۱۶ پابرجا (صفر جعل)", () => {
    expect(OWNER_DISCOVERY).toContain("DIR-TRUST-CHARTER-001");
    // کلید جعلی هرگز ساخته نمی‌شود — state صادقانه می‌ماند
    expect(OWNER_DISCOVERY).toContain('state: "auth_required"');
  });

  test("۹) اسناد — سند چارتر + بخش ۹ و ۱۰ AGENTS.md", () => {
    expect(existsSync("docs/MELKA-EQUITY-CHARTER.md")).toBe(true);
    const charter = readFileSync("docs/MELKA-EQUITY-CHARTER.md", "utf8");
    expect(charter).toContain("DIR-TRUST-CHARTER-001");
    expect(charter).toContain("ماده ۱۰");
    expect(AGENTS).toContain("۹. چارتر حاکمیتی ملکا");
    expect(AGENTS).toContain("۱۰. DIR-CSS-RESILIENCE-002");
  });

  test("۱۰) خزانهٔ دارایی (DIR-ASSET-VAULT-001) — اسکریپت + سیم‌کشی نگهبان", () => {
    expect(ASSET_VAULT).toContain("/home/z/melka-live");
    expect(ASSET_VAULT).toContain("melka-live.tar.gz");
    expect(WATCHDOG).toContain("ensure_asset_vault");
  });
});
