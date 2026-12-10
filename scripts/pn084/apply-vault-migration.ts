#!/usr/bin/env bun
/** PN-084 — اعمال مهاجرت خزانهٔ DepartmentCredential به custom.db (اتمیک) */
import { Database } from "bun:sqlite";

const db = new Database("/home/z/my-project/db/custom.db");
const sql = await Bun.file("/home/z/my-project/prisma/migrations/20261210_pn084_owner_extraction_credentials/migration.sql").text();

const exists = db.query("SELECT name FROM sqlite_master WHERE type='table' AND name='DepartmentCredential'").get();
if (exists) {
  console.log("table already exists — skip");
} else {
  db.run("BEGIN");
  try {
    db.run(sql);
    db.run("COMMIT");
  } catch (e) {
    db.run("ROLLBACK");
    console.error("MIGRATION FAIL:", (e as Error).message);
    process.exit(1);
  }
}

const row = db.query("SELECT name FROM sqlite_master WHERE type='table' AND name='DepartmentCredential'").get();
const idx = db.query("SELECT name FROM sqlite_master WHERE type='index' AND name='DepartmentCredential_department_key'").get();
const cols = (db.query("PRAGMA table_info(DepartmentCredential)").all() as Array<{ name: string }>).map((c) => c.name);
console.log("table:", (row as { name: string } | undefined)?.name, "| unique index:", (idx as { name: string } | undefined)?.name);
console.log("columns:", cols.join(","));
db.close();
