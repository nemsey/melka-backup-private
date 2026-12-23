// تست زندهٔ گام ۱ توکن ASH — ارسال کد یکبار مصرف به موبایل مالک (فرم رسمی سایت)
import { requestAshOtp } from "../src/lib/integrations/ashyaneh/ashyaneh-connector";
async function main() {
  const r = await requestAshOtp("09148412583");
  console.log(JSON.stringify(r, null, 2));
}
main();
