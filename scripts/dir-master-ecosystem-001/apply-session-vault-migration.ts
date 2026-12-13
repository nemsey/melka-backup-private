#!/usr/bin/env bun
/** DIR-MASTER-ECOSYSTEM-ORCHESTRATOR — اعمال مهاجرت خزانهٔ سشن مادر به DBها (اتمیک) */
import { Database } from "bun:sqlite";

const SQL = await Bun.file("/home/z/my-project/prisma/migrations/20261213_dir_master_ecosystem_001_session_vault/migration.sql").text();

for (const dbPath of ["/home/z/my-project/db/custom.db", "/home/z/my-project/db/test.db"]) {
  const db = new Database(dbPath);
  const exists = db.query("SELECT name FROM sqlite_master WHERE type='table' AND name='DepartmentSession'").get();
  if (exists) {
    console.log(`${dbPath}: table already exists — skip`);
    db.close();
    continue;
  }
  db.run("BEGIN");
  try {
    db.run(SQL);
    db.run("COMMIT");
  } catch (e) {
    db.run("ROLLBACK");
    console.error(`${dbPath} MIGRATION FAIL:`, (e as Error).message);
    process.exit(1);
  }
  const row = db.query("SELECT name FROM sqlite_master WHERE type='table' AND name='DepartmentSession'").get();
  const idx = db.query("SELECT name FROM sqlite_master WHERE type='index' AND name='DepartmentSession_department_key'").get();
  const cols = (db.query("PRAGMA table_info(DepartmentSession)").all() as Array<{ name: string }>).map((c) => c.name);
  console.log(`${dbPath}: table=${(row as { name: string }).name} uniqueIndex=${(idx as { name: string } | undefined)?.name} cols=${cols.join(",")}`);
  db.close();
}
