/**
 * lists-survival/hooks.ts — قلاب‌های ژورنال بقای فهرستهای چهارگانه (گام سوم)
 * ------------------------------------------------------------------------------------------------
 * نقطهٔ انقیاد واحد: پریمیتیو Table law (P6525) همهٔ فهرست‌ها را به این می‌رساند که
 * داده از مسیرهای گوناگون (سینک کاتالوگ · درون‌ریزی CRM · اصلاح تغییرات · فرم دستی)
 * در db.<model>.<op> می‌نشیند. قلاب‌های این فایل در «همان» $extends موجودِ src/lib/db.ts
 * (که پیش‌تر ستون‌های نرمال جست‌وجو را می‌نویسد) نشسته و «پیش از» هر نوشتنِ DB،
 * خطِ ژورنال بقای فهرست‌ها را می‌نویسند (write-ahead — عین ژورنال مشتریان).
 *
 * قواعد:
 *   · هر شکستِ ژورنال بی‌صدا بلعیده می‌شود — نوشتنِ اصلی هرگز متوقف نمی‌شود
 *     (ژورنال بهترین-تلاش است؛ DB و UNION لایه‌های دیگرند).
 *   · فقط فیلدهای تخت (string/number/boolean/null/تاریخ ISO) ژورنال می‌شوند —
 *     نوشتن‌های تودرتو (روابط) متعلق به مدل خودشان‌اند و از همان‌جا ژورنال می‌شوند.
 *   · create بدون id → شناسه در همین قلاب تولید و روی args نشانده می‌شود تا
 *     کلید ژورنال با ردیفِ ایجادشده یکی باشد (بازپخش دقیق).
 *   · updateMany با فیلتر کلیدی (id/کلید طبیعی — تک یا in-chunk) به «یک خط
 *     ژورنال به‌ازای هر ردیف» گسترش می‌یابد؛ فیلترهای غیرکلیدی (نرمال‌سازی
 *     جست‌وجو — دادهٔ مشتق) ژورنال نمی‌شوند.
 *   · delete/deleteMany = سنگ‌قبر پاکسازی مالک (DIR-CHANGES-TILE-002): بازپخش
 *     ردیفِ سنگ‌قبرشده را بازنمی‌گرداند و حذف را پس از ریست هم برقرار می‌کند.
 */

import {
  appendListsJournalLines,
  makeListsRowId,
  rowLine,
  tombstoneLine,
  type ListsJournalBase,
  type ListsModel,
} from "./journal";

type AnyRecord = Record<string, unknown>;

/** عملیات نوشتاریِ ژورنال‌شده */
export type ListsWriteOp = "create" | "createMany" | "upsert" | "update" | "updateMany" | "delete" | "deleteMany";

/**
 * حالت بازپخش — وقتی روشن است، قلاب‌ها چیزی ژورنال نمی‌کنند تا بازپخشِ خودِ ژورنال
 * به درجِ دوبارهٔ همان خط‌ها نینجامد (حلقهٔ بی‌پایان ژورنال↔بازپخش).
 * بازپخش (replay.ts) پیش از شروع روشنش و پس از پایان خاموشش می‌کند.
 */
let replayMode = false;
export function setListsReplayMode(on: boolean): void {
  replayMode = on;
}

/** میدان‌های کلید طبیعی هر مدل (برای استخراج کلید از where) */
const NATURAL_FIELDS = ["propertyCode", "requestCode", "personnelCode"] as const;

// ===================== کمکی‌های تخت‌سازی =====================

/** فقط مقادیر تخت ژورنال می‌شوند — Date → ISO · تودرتو/آرایه حذف (متعلق به روابط) */
function flatFields(data: AnyRecord | undefined | null): Record<string, unknown> | null {
  if (!data || typeof data !== "object") return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v instanceof Date) out[k] = v.toISOString();
    else if (v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean") out[k] = v;
    // تودرتو (روابط) و آرایه‌ها — متعلق به مدل دیگر؛ حذف
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** استخراج کلید از فیلتر where — id/txId یا کلید طبیعی (تک یا in-chunk) */
function keysFromWhere(pk: "id" | "txId", where: AnyRecord | undefined): {
  ids: string[];
  natural: { field: string; values: string[] } | null;
} {
  const ids: string[] = [];
  let natural: { field: string; values: string[] } | null = null;
  if (!where || typeof where !== "object") return { ids, natural };
  for (const [field, raw] of Object.entries(where)) {
    if (field === pk && typeof raw === "string") ids.push(raw);
    else if (field === pk && raw && typeof raw === "object" && Array.isArray((raw as AnyRecord).in)) {
      for (const v of (raw as { in: unknown[] }).in) if (typeof v === "string") ids.push(v);
    } else if ((NATURAL_FIELDS as readonly string[]).includes(field)) {
      const values: string[] = [];
      if (typeof raw === "string") values.push(raw);
      else if (raw && typeof raw === "object" && Array.isArray((raw as AnyRecord).in)) {
        for (const v of (raw as { in: unknown[] }).in) if (typeof v === "string") values.push(v);
      }
      if (values.length > 0 && !natural) natural = { field, values };
    }
  }
  return { ids, natural };
}

function naturalKeyOfData(model: ListsModel, data: Record<string, unknown> | null): string | null {
  if (!data) return null;
  if (model === "M1" && typeof data.propertyCode === "string") return data.propertyCode;
  if (model === "M2" && typeof data.requestCode === "string") return data.requestCode;
  if (model === "M4" && typeof data.personnelCode === "string") return data.personnelCode;
  return null;
}

const PK_BY_MODEL: Record<ListsModel, "id" | "txId"> = {
  M1: "id", M2: "id", M3: "id", M4: "id", TXE: "txId",
};

function pkOfData(model: ListsModel, data: Record<string, unknown> | null): string | null {
  if (!data) return null;
  const pk = PK_BY_MODEL[model];
  const v = data[pk];
  return typeof v === "string" && v.length > 0 ? v : null;
}

// ===================== قلاب اصلی — تماس از $extends در src/lib/db.ts =====================

/**
 * ژورنالِ یک عملیات نوشتن روی یکی از پنج مدل فهرست‌ها — «پیش از» query(args)
 * صدا زده می‌شود (write-ahead). بی‌صدا بهترین-تلاش: هر خطا بلعیده می‌شود.
 */
export function journalListsWrite(model: ListsModel, op: ListsWriteOp, args: AnyRecord): void {
  if (replayMode) return; // در حال بازپخشِ خود ژورنال هستیم — درج دوباره ممنوع
  try {
    const pk = PK_BY_MODEL[model];
    const bases: ListsJournalBase[] = [];

    switch (op) {
      case "create": {
        const data = (args.data ?? {}) as AnyRecord;
        // create بدون شناسه → تولید همین‌جا تا کلید ژورنال = ردیفِ ایجادشده
        const pkVal = pkOfData(model, data as Record<string, unknown> | null);
        if (!pkVal && pk === "id") data.id = makeListsRowId();
        else if (!pkVal && pk === "txId" && typeof data.txId !== "string") data.txId = makeListsRowId();
        const flat = flatFields(data);
        if (flat) bases.push(rowLine(model, String(flat[pk] ?? data[pk]), naturalKeyOfData(model, flat), flat));
        break;
      }
      case "createMany": {
        const raw = args.data;
        const rows: AnyRecord[] = Array.isArray(raw) ? (raw as AnyRecord[]) : raw ? [raw as AnyRecord] : [];
        for (const data of rows) {
          const pkVal = pkOfData(model, data as Record<string, unknown> | null);
          if (!pkVal) data[pk] = makeListsRowId();
          const flat = flatFields(data);
          if (flat) bases.push(rowLine(model, String(flat[pk]), naturalKeyOfData(model, flat), flat));
        }
        break;
      }
      case "upsert": {
        const create = (args.create ?? {}) as AnyRecord;
        const update = (args.update ?? {}) as AnyRecord;
        // اگر where با PK است و create بی‌id → انطباق کلید ژورنال و ردیف
        const whereKeys = keysFromWhere(pk, args.where as AnyRecord | undefined);
        if (!pkOfData(model, create as Record<string, unknown> | null) && whereKeys.ids.length === 1) {
          create[pk] = whereKeys.ids[0];
        }
        const merged = { ...create, ...update } as AnyRecord; // update برنده (آخرین وضعیت)
        const flat = flatFields(merged);
        if (flat) {
          const key = pkOfData(model, flat) ?? whereKeys.ids[0] ?? whereKeys.natural?.values[0] ?? "";
          if (key) bases.push(rowLine(model, key, naturalKeyOfData(model, flat), flat));
        }
        break;
      }
      case "update": {
        const flat = flatFields(args.data as AnyRecord | undefined);
        if (flat) {
          const whereKeys = keysFromWhere(pk, args.where as AnyRecord | undefined);
          const key = pkOfData(model, flat) ?? whereKeys.ids[0] ?? whereKeys.natural?.values[0] ?? null;
          if (key) bases.push(rowLine(model, key, naturalKeyOfData(model, flat) ?? whereKeys.natural?.values[0] ?? null, flat));
        }
        break;
      }
      case "updateMany": {
        // فقط فیلتر کلیدی ژورنال می‌شود (id/کلید طبیعی — عین الگوی chunkهای ۲۰۰تایی)
        const flat = flatFields(args.data as AnyRecord | undefined);
        const whereKeys = keysFromWhere(pk, args.where as AnyRecord | undefined);
        if (flat) {
          for (const id of whereKeys.ids) bases.push(rowLine(model, id, null, flat));
          if (whereKeys.natural) {
            for (const v of whereKeys.natural.values) bases.push(rowLine(model, v, v, flat));
          }
        }
        break;
      }
      case "delete": {
        const whereKeys = keysFromWhere(pk, args.where as AnyRecord | undefined);
        if (whereKeys.ids.length > 0) bases.push(tombstoneLine(model, "ids", whereKeys.ids));
        else if (whereKeys.natural) bases.push(tombstoneLine(model, "natural", whereKeys.natural.values));
        break;
      }
      case "deleteMany": {
        const where = args.where as AnyRecord | undefined;
        const whereKeys = keysFromWhere(pk, where);
        if (whereKeys.ids.length > 0) bases.push(tombstoneLine(model, "ids", whereKeys.ids));
        else if (whereKeys.natural) bases.push(tombstoneLine(model, "natural", whereKeys.natural.values));
        else if (!where || Object.keys(where).length === 0) bases.push(tombstoneLine(model, "all", []));
        // فیلتر غیرکلیدی — سنگ‌قبر صادقانه ممکن نیست؛ ژورنال نمی‌شود (هیچ‌یک در تولید نیست)
        break;
      }
      default:
        break;
    }

    if (bases.length > 0) appendListsJournalLines(bases);
  } catch {
    // بی‌صدا — قانون ۱۸: شکست ژورنال هرگز نوشتن اصلی را نمی‌شکند
  }
}
