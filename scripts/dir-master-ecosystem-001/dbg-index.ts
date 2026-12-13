import { buildExpertMobileIndex, expertMobileFor, normalizeExpertName } from "@/lib/experts/expert-mobile-index";
const index = buildExpertMobileIndex(
  [
    { fullName: "کارشناس تبریزی", mobile: "09141112233" },
    { fullName: "کارشناس همساز", mobile: "09129998877" },
  ],
  [
    { fullName: "کارشناس همساز", mobile: "09150000000" },
    { fullName: "علیرضا  آقائی", mobile: "09144367127" },
    { fullName: null, mobile: "09120000000" },
    { fullName: "بدون موبایل", mobile: null },
  ],
);
console.log("tabrizi:", expertMobileFor(index, "کارشناس تبریزی"));
console.log("hamnaz:", expertMobileFor(index, "کارشناس همساز"));
console.log("aqai-norm:", expertMobileFor(index, "علیرضا آقائی"));
const zwnj = "علیرضا\u200C آقائی";
console.log("aqai-zwnj:", expertMobileFor(index, zwnj));
console.log("norm('علیرضا  آقائی'):", JSON.stringify(normalizeExpertName("علیرضا  آقائی")));
console.log("norm('سيد علي كريمي'):", JSON.stringify(normalizeExpertName("سيد علي كريمي")));
console.log("null:", expertMobileFor(index, null));
console.log("unknown:", expertMobileFor(index, "نام‌ثبت‌نشده"));
