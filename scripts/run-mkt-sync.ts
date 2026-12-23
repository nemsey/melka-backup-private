// اجرای سینک MKT با نگاشت متقاضی اصلاح‌شده (گام دوم مالک)
import { runMktSync } from "../src/lib/integrations/melketun/mkt-connector";
async function main() {
  const stats = await runMktSync(null, { source: "manual" });
  console.log(JSON.stringify(stats, null, 2));
}
main();
