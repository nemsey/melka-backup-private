#!/usr/bin/env bun
/**
 * mkt-login.ts — DIR-MKT-GOLDEN100-20261226 · ورود تازه با اعتبارنامهٔ خزانه
 * سشن تازه در خزانه ذخیره می‌شود تا پروب‌ها و استخراج‌ها ادامه یابند.
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  const { readMktCredentials, mktCrmLogin, storeMktCrmSession } =
    await import("../../src/lib/integrations/melketun/mkt-connector");

  const creds = await readMktCredentials(db);
  if (!creds) { console.log("اعتبارنامهٔ MKT در خزانه نیست"); process.exit(2); }
  console.log(`اعتبارنامه هست (user=${creds.username}) — ورود زنده...`);
  const errors: string[] = [];
  const jar = await mktCrmLogin(creds.username, creds.password, errors);
  if (!jar) { console.log("ورود ناموفق:", errors.join(" | ")); process.exit(1); }
  await storeMktCrmSession(db, jar.toRecord());
  console.log(`ورود موفق (${Object.keys(jar.toRecord()).length} کوکی) — سشن در خزانه ثبت شد`);
  await db.$disconnect();
}

main().catch(async (e) => {
  console.error("خطا:", e instanceof Error ? e.stack : String(e));
  await db.$disconnect();
  process.exit(1);
});
