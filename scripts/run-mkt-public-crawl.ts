// DIR-MKT-ADDRESS-M4-001 — خزش سایت عمومی ملکتون: آدرس M1 + موبایل کارشناسان M4
import { crawlMktPublicSite } from "../src/lib/integrations/melketun/mkt-public-site";
async function main() {
  const t0 = Date.now();
  const res = await crawlMktPublicSite(db as never, {
    withDetails: true,
    patchExperts: true,
    audit: (d) => {
      console.log(JSON.stringify(d));
    },
  });
  console.log("\nCRAWL RESULT:", JSON.stringify({ ...res, sample: undefined, errors: res.errors.slice(0, 10) }, null, 2));
  console.log(`duration: ${((Date.now() - t0) / 60000).toFixed(1)} min`);
}
import { db } from "../src/lib/db";
main();
