/**
 * relay-ws.ts — DIR-RELAY-WEBSOCKET-001 (شورا · طبقه فوق‌محرمانه · P0 · ۷۲ ساعت)
 * ---------------------------------------------------------------------------
 * گیت‌وی WebSocket سرور برای رلهٔ ترموکس — «بازطراحی پروتکل، نه سرویس جدید»:
 *
 * فاز ۱ — جایگزینی Polling با Push:
 *   · اندپوینت ws(s)://…/relay/ws (مستعار: /api/mobile-relay/ws) روی «همان»
 *     سرور اصلی (پورت ۳۰۰۰) — با قلاب upgrade درون‌فرایندی؛ بدون پورت تازه.
 *   · سرور به‌محض آماده‌بودن کار، همان‌جا Push می‌کند (نه انتظار برای poll).
 *   · کنترل جریان اعتباری (backpressure): گوشی با پیام {"type":"ready","credit":N}
 *     ظرفیت خود را می‌گوید؛ سرور فقط تا سقف اعتبار درون‌پرواز می‌فرستد —
 *     آیتمِ بی‌جایگاه هرگز برای TTL ۳۰۰ثیمی برداشته نمی‌شود.
 *   · گروه‌بندی ۵تایی (فاز ۴ سمت سرور): هر push حداکثر RELAY_WS_GROUP آیتم
 *     (claim اتمیک همان claimRelayBatch — سازگار کامل با رله‌های poll-محور قدیم).
 *   · Fallback طبیعی: قطع WS هیچ داده‌ای نمی‌سوزاند — نسل‌های قدیمی و هر رلهٔ
 *     قطع‌شده همان مسیر poll را دارند؛ صف مال هر دو مسیر است.
 *   · AuditLog: relay:websocket:{state}:{reconnect_count} (عین متن دستور)
 *     + relay:cache:hit/miss (فاز ۵ — شمارنده‌های گوشی از پیام hb/hb-بسته).
 *
 * احراز (عین قرارداد PN-030/031 · سه هدر روی درخواست upgrade):
 *   X-Melka-Relay-Device · X-Melka-Timestamp · X-Melka-Signature
 *   پیام امضا: "POST\n/relay/ws\nsha256(\"\")\nts" — همان relayAuthMessage؛
 *   پنجرهٔ ±۵ دقیقه (ضد replay) · ابطال‌شده = رد قطعی.
 *
 * پیاده‌سازی RFC 6455 بومی (صفر وابستگی تازه — node:crypto + node:http):
 *   دست‌دادگی (Sec-WebSocket-Accept) · فریم‌بندی متنی/پینگ/پونگ/کلوز ·
 *   ماسک‌زدایی سمت کلاینت · تکه‌تکه‌شدگی (continuation) · سقف فریم ۱MB.
 *
 * قوانین پابرجا: صفر لاگ محتوا (فقط شمارنده) · صفر auto_execute (گوشی فقط
 * منتقل می‌کند) · whitelist میزبان هنگام enqueue (این گیت‌وی فقط توزیع می‌کند).
 */

import type { Server as HttpServer, IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { createHash, createHmac } from "node:crypto";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import {
  relayHmacHex,
  relayTimingSafeEq,
  claimRelayBatch,
  noteRelayPollSeen,
  markRelayEnrollCompleted,
  RELAY_TIMESTAMP_WINDOW_MS,
  type RelayDispatchedItem,
} from "@/lib/melk-api/relay";

/** مسیرهای پذیرفته‌شده اندپوینت WS — مسیر اصلی مطابق دستور: /relay/ws */
export const RELAY_WS_PATHS = ["/relay/ws", "/api/mobile-relay/ws"] as const;

/** فاز ۴ — اندازهٔ گروه هر push (صف‌های ۵تایی عین دستور) */
export const RELAY_WS_GROUP = 5;
/** اعتبار اولیهٔ درون‌پرواز (۲ گروه) — گوشی با ready تازه می‌کند */
export const RELAY_WS_INITIAL_CREDIT = RELAY_WS_GROUP * 2;
/** فاصلهٔ چرخهٔ push (پس از ۱.۲ث بدون خبرِ ready دوباره می‌آزماید) */
const PUSH_TICK_MS = 1_200;
/** پینگ سرور هر ۲۵ث — پونگ‌نرسیده تا ۳۰ث = اتصال مرده */
const WS_PING_INTERVAL_MS = 25_000;
const WS_PONG_TIMEOUT_MS = 30_000;
/** حداکثر اتصال همزمان (دستگاه‌های ثبت‌شده) — ضد سوءاستفاده */
const MAX_WS_CONNECTIONS = 4;
/** سقف یک فریم متن (فریم‌های این قرارداد همیشه کوچک‌اند — دفاع عمقی) */
const MAX_WS_FRAME_BYTES = 1024 * 1024;

const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

interface WsConn {
  deviceId: string;
  socket: Duplex;
  alive: boolean;
  connectedAt: number;
  lastPongAt: number;
  /** اعتبار درون‌پرواز گزارش‌شدهٔ گوشی (آیتم‌هایی که می‌تواند همزمان بپذیرد) */
  credit: number;
  reconnectCount: number;
  jobsPushed: number;
  cacheHit: number;
  cacheMiss: number;
  lastHbAt: number;
  /** تجمیع کش برای AuditLog ضدسیل (نرخ: هر ۶۰ث) */
  lastCacheAuditAt: number;
  pendingAuditHit: number;
  pendingAuditMiss: number;
  buffer: Buffer;
  fragments: Buffer[];
  fragmentOpcode: number;
  closed: boolean;
}

interface GatewayState {
  attached: boolean;
  conns: Map<string, WsConn>;
  pushTimer: NodeJS.Timeout | null;
  pingTimer: NodeJS.Timeout | null;
  enabled: boolean;
}

/**
 * وضعیت گیت‌وی —singleton روی globalThis.
 * چرا: Next.js باندل instrumentation را جدا از باندل روت‌ها می‌سازد؛ بدون
 * لنگر سراسری، دو نمونهٔ ماژول دو «state» جدا می‌ساختند و روت‌های وضعیت
 * (مثل /api/admin/relay/status) نسخهٔ خودشان را می‌دیدند — گیت‌وی وصل بود اما
 * UI صادقانه attached:false نشان می‌داد (شاهد زندهٔ ۲۰۲۶-۱۲-۲۲ · دیاگ
 * DIR-RELAY-WEBSOCKET-001). لنگر جهانی همان شیء واحد را به هر دو باندل می‌دهد.
 */
const GATEWAY_STATE_KEY = "__melkaRelayWsGatewayState";

function createGatewayState(): GatewayState {
  return {
    attached: false,
    conns: new Map(),
    pushTimer: null,
    pingTimer: null,
    enabled: process.env.MELK_RELAY_WS !== "disabled",
  };
}

const globalWithState = globalThis as { __melkaRelayWsGatewayState?: GatewayState };
const state: GatewayState =
  globalWithState.__melkaRelayWsGatewayState ??
  (globalWithState.__melkaRelayWsGatewayState = createGatewayState());
// GATEWAY_STATE_KEY فقط برای نام‌گذاری مستند است؛ دسترسی بالا مستقیم تایپ‌شده است
void GATEWAY_STATE_KEY;

/* ───────────────────────── AuditLog (قانون ۲۰ — بدون محتوا) ───────────────────────── */

async function auditWs(detail: string, actor = "public"): Promise<void> {
  try {
    await db.auditLog.create({ data: { action: "RELAY_WEBSOCKET", actor, detail } });
  } catch {
    /* بهترین-تلاش — پایداری گیت‌وی هرگز به لاگ گره نمی‌خورد */
  }
}

/** فاز ۵ — ردیف‌های کش گوشین با تجمیع ۶۰ث (ضد سیل): relay:cache:hit/miss */
function noteCacheCounters(conn: WsConn, hit: number, miss: number): void {
  conn.cacheHit += hit;
  conn.cacheMiss += miss;
  conn.pendingAuditHit += hit;
  conn.pendingAuditMiss += miss;
  const now = Date.now();
  if (now - conn.lastCacheAuditAt >= 60_000) {
    const h = conn.pendingAuditHit;
    const m = conn.pendingAuditMiss;
    conn.lastCacheAuditAt = now;
    conn.pendingAuditHit = 0;
    conn.pendingAuditMiss = 0;
    if (h > 0) void auditWs(`relay:cache:hit:${h}`, `relay:${conn.deviceId}`);
    if (m > 0) void auditWs(`relay:cache:miss:${m}`, `relay:${conn.deviceId}`);
  }
}

/* ───────────────────────── فریم‌بندی RFC 6455 (بومی · صفر وابستگی) ───────────────────────── */

function wsAcceptKey(key: string): string {
  return createHash("sha1").update(key + WS_GUID).digest("base64");
}

/** فریم سرور→کلاینت (بدون ماسک — مجاز فقط سمت سرور) */
export function wsEncodeFrame(opcode: number, payload: Buffer): Buffer {
  const len = payload.length;
  let header: Buffer;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  header[0] = 0x80 | opcode; // FIN=1
  return Buffer.concat([header, payload]);
}

function wsSendText(conn: WsConn, text: string): boolean {
  if (conn.closed) return false;
  try {
    conn.socket.write(wsEncodeFrame(0x1, Buffer.from(text, "utf8")));
    return true;
  } catch {
    return false;
  }
}

function wsSendClose(conn: WsConn, code = 1000): void {
  if (conn.closed) return;
  try {
    const body = Buffer.allocUnsafe(2);
    body.writeUInt16BE(code, 0);
    conn.socket.write(wsEncodeFrame(0x8, body));
  } catch {
    /* بهترین-تلاش */
  }
}

function wsSendPing(conn: WsConn): void {
  if (conn.closed) return;
  try {
    conn.socket.write(wsEncodeFrame(0x9, randomBytes(4)));
  } catch {
    /* بهترین-تلاش */
  }
}

/** نتیجهٔ رمزگشایی یک فریم کامل از بافر — null = هنوز ناقص */
interface DecodedFrame {
  opcode: number;
  fin: boolean;
  payload: Buffer;
  rest: Buffer;
}

export function wsDecodeFrame(buf: Buffer): DecodedFrame | null {
  if (buf.length < 2) return null;
  const fin = (buf[0] & 0x80) !== 0;
  const opcode = buf[0] & 0x0f;
  const masked = (buf[1] & 0x80) !== 0;
  let len = buf[1] & 0x7f;
  let off = 2;
  if (len === 126) {
    if (buf.length < 4) return null;
    len = buf.readUInt16BE(2);
    off = 4;
  } else if (len === 127) {
    if (buf.length < 10) return null;
    const big = buf.readBigUInt64BE(2);
    if (big > BigInt(MAX_WS_FRAME_BYTES)) throw new Error("frame too large");
    len = Number(big);
    off = 10;
  }
  if (len > MAX_WS_FRAME_BYTES) throw new Error("frame too large");
  const maskLen = masked ? 4 : 0;
  if (buf.length < off + maskLen + len) return null;
  let payload = buf.subarray(off + maskLen, off + maskLen + len);
  if (masked) {
    const mask = buf.subarray(off, off + 4);
    const out = Buffer.allocUnsafe(len);
    for (let i = 0; i < len; i++) out[i] = payload[i] ^ mask[i & 3];
    payload = out;
  }
  return { opcode, fin, payload, rest: buf.subarray(off + maskLen + len) };
}

/* ───────────────────────── احراز درخواست upgrade ───────────────────────── */

function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

async function verifyWsUpgrade(headers: Headers): Promise<{ ok: true; deviceId: string } | { ok: false; reason: string }> {
  const deviceId = headers.get("x-melka-relay-device")?.trim() ?? "";
  const ts = headers.get("x-melka-timestamp")?.trim() ?? "";
  const sig = headers.get("x-melka-signature")?.trim() ?? "";
  if (!deviceId || !ts || !sig) return { ok: false, reason: "missing auth headers" };
  const tsNum = Number(ts);
  if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > RELAY_TIMESTAMP_WINDOW_MS) {
    return { ok: false, reason: "stale request" };
  }
  const device = await db.relayDevice.findUnique({ where: { deviceId } });
  if (!device) return { ok: false, reason: "unknown device" };
  if (device.revokedAt) return { ok: false, reason: "device revoked" };
  // پیام امضا — همان قرارداد سه‌ردیفی با بدنهٔ خالی (مسیر WS بدنهٔ HTTP ندارد)
  const expected = relayHmacHex(device.secret, `POST\n/relay/ws\n${sha256Hex("")}\n${ts}`);
  if (!relayTimingSafeEq(expected, sig.toLowerCase())) return { ok: false, reason: "forbidden" };
  return { ok: true, deviceId };
}

/* ───────────────────────── حلقهٔ push (فاز ۱ + گروه ۵تایی فاز ۴) ───────────────────────── */

async function pushOnce(conn: WsConn): Promise<void> {
  if (conn.closed || conn.credit < 1) return;
  // فقط تا سقف اعتبار گوشی — backpressure: آیتمِ بی‌جایگاه برای TTL برداشته نمی‌شود
  const take = Math.min(RELAY_WS_GROUP, conn.credit);
  let items: RelayDispatchedItem[];
  try {
    items = await claimRelayBatch(conn.deviceId, take);
  } catch {
    return; // خطای گذرا DB — تیک بعدی
  }
  if (items.length === 0) return;
  conn.credit -= items.length;
  conn.jobsPushed += items.length;
  wsSendText(conn, JSON.stringify({ type: "jobs", items: items.map((it) => ({ ...it, group: Math.min(items.length, RELAY_WS_GROUP) })) }));
}

function pushTick(): void {
  for (const conn of state.conns.values()) {
    void pushOnce(conn);
  }
}

/** اعلان درون‌فرایندی — صف‌گذاری تازه از روت‌های اپ (بهترین-تلاش، بی‌درنگ‌ترین push) */
function notifyNewJobs(): void {
  if (!state.attached || state.conns.size === 0) return;
  // تیک بی‌درنگ — بی‌آنکه بر رسالت ۱.۲ث تکیه کنیم؛ هنوز به اعتبار گوشی مقید است
  setImmediate(() => pushTick());
}

function startTimers(): void {
  if (!state.pushTimer) {
    state.pushTimer = setInterval(() => pushTick(), PUSH_TICK_MS);
    state.pushTimer.unref?.();
  }
  if (!state.pingTimer) {
    state.pingTimer = setInterval(() => {
      const now = Date.now();
      for (const conn of state.conns.values()) {
        if (conn.closed) continue;
        if (now - conn.lastPongAt > WS_PONG_TIMEOUT_MS) {
          // اتصال مرده — پونگ ۳۰ث نیامد؛ بستن پاک (گوشی خودش بازمی‌گردد — fallback poll)
          void auditWs(`relay:websocket:dead:${conn.reconnectCount}`, `relay:${conn.deviceId}`);
          closeConn(conn, 1001);
          continue;
        }
        conn.alive = false;
        wsSendPing(conn);
      }
    }, WS_PING_INTERVAL_MS);
    state.pingTimer.unref?.();
  }
}

/* ───────────────────────── پیام‌های گوشی (hb/ready) ───────────────────────── */

async function handleClientMessage(conn: WsConn, text: string): Promise<void> {
  let msg: { type?: string; credit?: number; reconnectCount?: number; cacheHit?: number; cacheMiss?: number };
  try {
    msg = JSON.parse(text) as typeof msg;
  } catch {
    return; // فریم ناقص/نامعتبر — نادیده (صفر لاگ محتوا)
  }
  switch (msg.type) {
    case "hb": {
      conn.lastHbAt = Date.now();
      conn.lastPongAt = Date.now(); // hb = نشانهٔ زنده‌بودن مثل پونگ
      if (typeof msg.reconnectCount === "number") conn.reconnectCount = msg.reconnectCount;
      if (typeof msg.cacheHit === "number" || typeof msg.cacheMiss === "number") {
        noteCacheCounters(conn, msg.cacheHit ?? 0, msg.cacheMiss ?? 0);
      }
      await noteRelayPollSeen(conn.deviceId).catch(() => undefined);
      return;
    }
    case "ready": {
      // گوشی ظرفیت آزاد کرد — فوراً گروه بعدی (push بی‌درنگ، بدون انتظار تیک)
      const reported = typeof msg.credit === "number" ? Math.max(0, Math.min(Math.floor(msg.credit), RELAY_WS_INITIAL_CREDIT)) : RELAY_WS_GROUP;
      conn.credit = reported;
      await pushOnce(conn);
      return;
    }
    default:
      return; // ناشناخته — سازگاری عقبه (نسل‌های آینده فیلد تازه می‌فرستند)
  }
}

/* ───────────────────────── چرخهٔ عمر اتصال ───────────────────────── */

function closeConn(conn: WsConn, code: number): void {
  if (conn.closed) return;
  conn.closed = true;
  wsSendClose(conn, code);
  try {
    conn.socket.destroy();
  } catch {
    /* بهترین-تلاش */
  }
  if (state.conns.get(conn.deviceId) === conn) state.conns.delete(conn.deviceId);
  void auditWs(`relay:websocket:disconnected:${conn.reconnectCount}`, `relay:${conn.deviceId}`);
}

function onData(conn: WsConn, chunk: Buffer): void {
  conn.buffer = conn.buffer.length ? Buffer.concat([conn.buffer, chunk]) : chunk;
  try {
    for (;;) {
      const frame = wsDecodeFrame(conn.buffer);
      if (!frame) break;
      conn.buffer = frame.rest;
      if (frame.opcode === 0x8) {
        // کلوز از گوشی — پاسخ متقارن + بستن پاک
        closeConn(conn, 1000);
        return;
      }
      if (frame.opcode === 0x9) {
        // پینگ گوشی → پونگ (فریم کنترلی: بلافاصله)
        try {
          conn.socket.write(wsEncodeFrame(0xa, frame.payload));
        } catch {
          /* بهترین-تلاش */
        }
        continue;
      }
      if (frame.opcode === 0xa) {
        conn.lastPongAt = Date.now();
        conn.alive = true;
        continue;
      }
      if (frame.opcode === 0x1 || frame.opcode === 0x2) {
        if (frame.fin) {
          void handleClientMessage(conn, frame.payload.toString("utf8"));
        } else {
          conn.fragments = [frame.payload];
          conn.fragmentOpcode = frame.opcode;
        }
        continue;
      }
      if (frame.opcode === 0x0) {
        conn.fragments.push(frame.payload);
        if (frame.fin && conn.fragments.length > 0) {
          const whole = Buffer.concat(conn.fragments);
          const opcode = conn.fragmentOpcode;
          conn.fragments = [];
          if (opcode === 0x1) void handleClientMessage(conn, whole.toString("utf8"));
        }
        continue;
      }
    }
  } catch {
    // فریم بزرگ/خراب — بستن با خطای پروتکل (بدون لاگ محتوا)
    closeConn(conn, 1009);
  }
}

function handleUpgrade(req: IncomingMessage, socket: Duplex): void {
  const url = (req.url ?? "").split("?")[0];
  if (!(RELAY_WS_PATHS as readonly string[]).includes(url)) {
    // مسیر ما نیست — اگر شنوندهٔ upgrade دیگری نیست، سوکت را نمی‌توان رها کرد
    if (req.socket.listenerCount("upgrade") <= 1) socket.destroy();
    return;
  }
  const key = req.headers["sec-websocket-key"];
  if (typeof key !== "string" || !key) {
    socket.write("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
    socket.destroy();
    return;
  }
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (typeof v === "string") headers.set(k, v);
    else if (Array.isArray(v)) headers.set(k, v.join(","));
  }
  void (async () => {
    const auth = await verifyWsUpgrade(headers);
    if (!auth.ok) {
      socket.write(`HTTP/1.1 403 Forbidden\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n{"ok":false,"error":"${auth.reason}","serverTime":${Date.now()}}`);
      socket.destroy();
      return;
    }
    if (state.conns.size >= MAX_WS_CONNECTIONS && !state.conns.has(auth.deviceId)) {
      socket.write("HTTP/1.1 429 Too Many Connections\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }
    // تک‌نمونه به‌ازای دستگاه — اتصال تازه، قدیمی را پاک می‌بندد
    const old = state.conns.get(auth.deviceId);
    if (old) {
      old.closed = true;
      try {
        old.socket.destroy();
      } catch {
        /* بهترین-تلاش */
      }
      state.conns.delete(auth.deviceId);
    }
    socket.write(
      "HTTP/1.1 101 Switching Protocols\r\n" +
        "Upgrade: websocket\r\n" +
        "Connection: Upgrade\r\n" +
        `Sec-WebSocket-Accept: ${wsAcceptKey(key)}\r\n` +
        "Cache-Control: no-store\r\n" +
        "\r\n"
    );
    const conn: WsConn = {
      deviceId: auth.deviceId,
      socket,
      alive: true,
      connectedAt: Date.now(),
      lastPongAt: Date.now(),
      credit: RELAY_WS_INITIAL_CREDIT,
      reconnectCount: 0,
      jobsPushed: 0,
      cacheHit: 0,
      cacheMiss: 0,
      lastHbAt: Date.now(),
      lastCacheAuditAt: Date.now(),
      pendingAuditHit: 0,
      pendingAuditMiss: 0,
      buffer: Buffer.alloc(0),
      fragments: [],
      fragmentOpcode: 0,
      closed: false,
    };
    state.conns.set(auth.deviceId, conn);
    socket.on("data", (c: Buffer) => onData(conn, c));
    socket.on("error", () => closeConn(conn, 1011));
    socket.on("close", () => closeConn(conn, 1006));
    // رویداد upgrade همیشه net.Socket زندهٔ TCP می‌دهد؛ تایپ پایه Duplex است —
    // cast موضعی برای setNoDelay (بهبود تأخیر Nagle) — شتاب‌دهی پایدار تایپ‌سیف.
    (socket as import("node:net").Socket).setNoDelay(true);
    // اتصال WS موفق = حضور زندهٔ دستگاه (عین poll) + سوختن نهایی کد بخشنده
    await noteRelayPollSeen(auth.deviceId).catch(() => undefined);
    await markRelayEnrollCompleted(auth.deviceId).catch(() => undefined);
    void auditWs("relay:websocket:connected:0", `relay:${auth.deviceId}`);
    startTimers();
    // خوش‌آمد — نسخهٔ قرارداد (نسل‌های قدیمی فیلد ناشناخته را نادیده می‌گیرند)
    wsSendText(conn, JSON.stringify({ type: "hello", proto: 1, group: RELAY_WS_GROUP, credit: RELAY_WS_INITIAL_CREDIT, push: true }));
    // اگر صف از پیش پر بود (اتصال تازه)، بی‌درنگ اولین گروه
    void pushOnce(conn);
  })();
}

/* ───────────────────────── رابط عمومی ───────────────────────── */

/**
 * نصب گیت‌وی روی سرور HTTP اصلی — idempotent.
 * از instrumentation (بوت) یا تست فراخوانی می‌شود.
 */
export function attachRelayWsGateway(server: HttpServer): { attached: boolean; reason?: string } {
  if (!state.enabled) return { attached: false, reason: "disabled" };
  if (state.attached) return { attached: true, reason: "already" };
  server.on("upgrade", (req, socket) => handleUpgrade(req, socket));
  state.attached = true;
  startTimers();
  return { attached: true };
}

/** قلاب اعلان سراسری — relay.ts بدون import چرخه‌ای صدایش می‌زند */
if (typeof globalThis === "object") {
  (globalThis as { __melkaRelayWsNotify?: () => void }).__melkaRelayWsNotify = notifyNewJobs;
}

/** نمای وضعیت برای گزارش/UI — صفر محتوا، فقط شمارنده */
export function relayWsStats(): {
  enabled: boolean;
  attached: boolean;
  groupSize: number;
  initialCredit: number;
  connections: Array<{
    deviceId: string;
    connectedAt: number;
    uptimeMs: number;
    credit: number;
    reconnectCount: number;
    jobsPushed: number;
    cacheHit: number;
    cacheMiss: number;
    lastHbAt: number;
  }>;
} {
  return {
    enabled: state.enabled,
    attached: state.attached,
    groupSize: RELAY_WS_GROUP,
    initialCredit: RELAY_WS_INITIAL_CREDIT,
    connections: [...state.conns.values()].map((c) => ({
      deviceId: c.deviceId,
      connectedAt: c.connectedAt,
      uptimeMs: Date.now() - c.connectedAt,
      credit: c.credit,
      reconnectCount: c.reconnectCount,
      jobsPushed: c.jobsPushed,
      cacheHit: c.cacheHit,
      cacheMiss: c.cacheMiss,
      lastHbAt: c.lastHbAt,
    })),
  };
}

/** فقط برای تست — بازنشانی وضعیت گیت‌وی */
export function __resetRelayWsForTest(): void {
  for (const conn of state.conns.values()) {
    conn.closed = true;
    try {
      conn.socket.destroy();
    } catch {
      /* بهترین-تلاش */
    }
  }
  state.conns.clear();
  if (state.pushTimer) {
    clearInterval(state.pushTimer);
    state.pushTimer = null;
  }
  if (state.pingTimer) {
    clearInterval(state.pingTimer);
    state.pingTimer = null;
  }
  state.attached = false;
}
