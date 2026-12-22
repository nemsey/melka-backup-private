/** DIR-USER-SCOPE-EXTRACTION — شمارش قبل/بعد M1/M2 دپارتمان (شاهد زندهٔ استخراج) */
import { db } from "../../src/lib/db";

const dept = (process.argv[2] ?? "azarmelk") as never;
const [m1Total, m1WithOwner, m2Total, m2WithCustomer] = await Promise.all([
  db.propertyRecord.count({ where: { tenantId: dept } }),
  db.propertyRecord.count({ where: { tenantId: dept, rawOwnerName: { not: null } } }),
  db.requestRecord.count({ where: { tenantId: dept } }),
  db.requestRecord.count({ where: { tenantId: dept, customerName: { not: null } } }),
]);
console.log(JSON.stringify({ at: new Date().toISOString(), department: String(dept), m1Total, m1WithOwner, m2Total, m2WithCustomer }));
process.exit(0);
