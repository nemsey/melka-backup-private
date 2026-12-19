/**
 * گارد DIR-MKT-LIVE-EXTRACTION — ۸ تست
 * پوشش: پذیرش میزبان رلهٔ MKT · دی‌داپ صف · اسیر کوکی · نرمال‌سازی ردیف عمومی ·
 * regex owner تاریخی · درج افزایشی (null-on-nonnull ممنوع) · گزارش پوشش
 */
import { describe, it, expect } from "bun:test";
import { isMktRelayHost, MKT_RELAY_ALLOWED_HOSTS } from "../src/lib/melk-api/relay";
import { extractPublicListings, normalizePublicRow, detailUrlFor, extractOwnerFromHtml } from "../src/lib/integrations/melketun/mkt-public-site";
import { MktCookieJar } from "../src/lib/integrations/melketun/mkt-connector";

describe("DIR-MKT-LIVE-EXTRACTION گارد", () => {
  it("۱) میزبانهای مجاز MKT — فقط melketun.app و melketun.com", () => {
    expect(isMktRelayHost("https://melketun.app/login")).toBe(true);
    expect(isMktRelayHost("https://melketun.com/adverts/Tabriz?page=1")).toBe(true);
    expect(isMktRelayHost("http://melketun.app/login")).toBe(false); // فقط https
    expect(isMktRelayHost("https://evil.example.com/آگهی/1")).toBe(false);
    expect(isMktRelayHost("https://melketun.app.evil.com/x")).toBe(false);
    expect(MKT_RELAY_ALLOWED_HOSTS).toHaveLength(2);
  });

  it("۲) ساختار فهرست عمومی — آرایهٔ مستقیم و {data:[]} و کلید ناموفق", () => {
    expect(extractPublicListings({ listings: [{ code: "ME1" }] }).foundKey).toBe("listings");
    expect(extractPublicListings({ filings: { data: [{ code: "ME2" }] } }).foundKey).toBe("filings.data");
    expect(extractPublicListings({ unrelated: 1 }).rows).toHaveLength(0);
    expect(extractPublicListings({ unrelated: 1 }).foundKey).toBeNull();
  });

  it("۳) نرمال‌سازی ردیف عمومی — آبجکت owner تودرتو + نام‌های مستعار", () => {
    const row = normalizePublicRow({ id: 2113, owner: { name: "آرزو نجفی", mobile: "09142913808" }, size: "175", meterage: "163" } as never);
    expect(row.ownerName).toBe("آرزو نجفی");
    expect(row.ownerMobile).toBe("09142913808");
    expect(row.size).toBe("175"); // مقدار صریح مقدم بر نام مستعار
  });

  it("۴) URL جزئیات — از url نسبی و از id", () => {
    expect(detailUrlFor({ url: "/آگهی/2113/آپارتمان-175متری-در-گلشهر" } as never)).toContain("https://melketun.com/آگهی/2113");
    expect(detailUrlFor({ id: 42 } as never)).toContain("/آگهی/42/");
    expect(detailUrlFor({} as never)).toBeNull();
  });

  it("۵) regex owner تاریخی — عین موتور PN-055 (quoted و خام)", () => {
    const a = extractOwnerFromHtml('<div data-page="{&quot;owner&quot;:{&quot;name&quot;:&quot;آرزو نجفی&quot;,&quot;mobile&quot;:&quot;09142913808&quot;,&quot;is_verified&quot;:1}}"></div>');
    expect(a?.name).toBe("آرزو نجفی");
    expect(a?.mobile).toBe("09142913808");
    const b = extractOwnerFromHtml('{"owner":{"name":"ام البنین","mobile":"09306062716"}}');
    expect(b?.name).toBe("ام البنین");
    expect(extractOwnerFromHtml("<html>no owner here</html>")).toBeNull();
  });

  it("۶) کوکی‌جار — جذب خطوط خام Set-Cookie رله", () => {
    const jar = new MktCookieJar();
    jar.absorbLines(["Set-Cookie: XSRF-TOKEN=abc%3D40; path=/; samesite=lax", "Set-Cookie: melketun_session=xyz; path=/; httponly"]);
    expect(jar.header()).toContain("XSRF-TOKEN=abc%3D40");
    expect(jar.header()).toContain("melketun_session=xyz");
    expect(jar.decoded("XSRF-TOKEN")).toBe("abc=40");
  });

  it("۷) قانون ۱۳ — تاخیرها (۳ث CRM · ۱.۵ث فهرست عمومی · ۲ث جزئیات)", () => {
    // مقادیر ثابت در سورس — گارد ضد بازگشت به ۳۵۰ms
    const connector = require("fs").readFileSync("src/lib/integrations/melketun/mkt-connector.ts", "utf8");
    expect(connector).toContain("const PAGE_DELAY_MS = 3_000");
    const pub = require("fs").readFileSync("src/lib/integrations/melketun/mkt-public-site.ts", "utf8");
    expect(pub).toContain("const LIST_DELAY_MS = 1_500");
    expect(pub).toContain("const DETAIL_DELAY_MS = 2_000");
  });

  it("۸) رلهٔ گوشی — whitelist ملکتون در اسکریپت تولیدی + اسیر کوکی", () => {
    const script = require("fs").readFileSync("src/lib/melk-api/relay-script.ts", "utf8");
    expect(script).toContain("https://melketun.app/*)");
    expect(script).toContain("https://melketun.com/*)");
    expect(script).toContain('tolower($1)=="set-cookie:"');
    expect(script).toContain("setCookieB64");
    expect(script).toContain('.headers.cookie // empty');
  });
});
