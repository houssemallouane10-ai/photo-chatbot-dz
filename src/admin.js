// Tableau de bord sghir l'photographe: les réservations, les conversations, les dates m3ammrin
import express from "express";
import crypto from "node:crypto";
import { config } from "./config.js";
import {
  addMessage, blockDate, getHistory, getUser, listBlocked, listBookings, listConversations, pauseUser, resumeUser,
  setBookingStatus, unblockDate,
} from "./db.js";
import { sendText } from "./meta.js";

export const admin = express.Router();

admin.use((req, res, next) => {
  if (!config.admin.password) return res.status(503).send("Zid ADMIN_PASSWORD f .env bach tefteh l'admin.");
  const [type, b64] = (req.headers.authorization ?? "").split(" ");
  const pass = type === "Basic" && b64 ? Buffer.from(b64, "base64").toString().split(":").slice(1).join(":") : "";
  const a = Buffer.from(crypto.createHash("sha256").update(pass).digest("hex"));
  const b = Buffer.from(crypto.createHash("sha256").update(config.admin.password).digest("hex"));
  if (crypto.timingSafeEqual(a, b)) return next();
  res.set("WWW-Authenticate", 'Basic realm="admin"').status(401).send("Mot de passe ghalet");
});
admin.use(express.urlencoded({ extended: false }));

const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (ms) =>
  ms ? new Intl.DateTimeFormat("fr-FR", { timeZone: config.bot.timezone, dateStyle: "short", timeStyle: "short" }).format(ms) : "";

const page = (title, body) => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>
body{font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;margin:0;background:#f6f4f1;color:#222}
header{background:#1f1b16;color:#fff;padding:14px 18px;display:flex;gap:16px;align-items:center;flex-wrap:wrap}
header a{color:#f0d9b5;text-decoration:none}main{padding:16px;max-width:1100px;margin:auto}
section{background:#fff;border-radius:12px;padding:14px;margin-bottom:16px;box-shadow:0 1px 3px #0001}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{padding:8px;border-bottom:1px solid #eee;text-align:right;vertical-align:top}
.tag{padding:2px 8px;border-radius:10px;font-size:12px}.pending{background:#fff3cd}.confirmed{background:#d1e7dd}.cancelled{background:#f8d7da}
button,input,select{font:inherit;padding:6px 10px;border-radius:8px;border:1px solid #ccc;background:#fff}button{cursor:pointer}
form{display:inline}.msg{padding:8px 12px;border-radius:12px;margin:6px 0;max-width:80%;white-space:pre-wrap}
.client{background:#eee;margin-left:auto}.bot{background:#e6f0ff;margin-right:auto}.human{background:#f7e6c9;margin-right:auto}
.small{color:#888;font-size:12px}
</style></head><body><header><b>📸 Admin chatbot</b><a href="/admin">الرئيسية</a>
<span class="small">البوت: ${config.bot.enabled ? "🟢 خدام" : "🔴 حابس"}</span>
<form method="post" action="/admin/toggle"><button>${config.bot.enabled ? "حبّس البوت" : "شعّل البوت"}</button></form></header>
<main>${body}</main></body></html>`;

admin.get("/", (req, res) => {
  const bookings = listBookings();
  const convs = listConversations();
  const blocked = listBlocked();
  res.send(
    page(
      "Admin",
      `<section><h3>📅 الحجوزات (${bookings.length})</h3><table>
<tr><th>#</th><th>الزبون</th><th>تيليفون</th><th>الخدمة</th><th>التاريخ</th><th>البلاصة</th><th>تفاصيل</th><th>الحالة</th><th></th></tr>
${bookings
  .map(
    (b) => `<tr><td>${b.id}</td><td><a href="/admin/c/${encodeURIComponent(b.user_key)}">${esc(b.full_name)}</a></td>
<td><a href="tel:${esc(b.phone)}">${esc(b.phone)}</a></td><td>${esc(b.service)}</td><td>${esc(b.event_date)}</td>
<td>${esc(b.location)}</td><td>${esc(b.details)}</td><td><span class="tag ${b.status}">${b.status}</span></td>
<td><form method="post" action="/admin/booking/${b.id}"><select name="status">
${["pending", "confirmed", "cancelled"].map((s) => `<option ${s === b.status ? "selected" : ""}>${s}</option>`).join("")}
</select> <button>حفظ</button></form></td></tr>`,
  )
  .join("")}</table>
<p class="small">"confirmed" = الdate تتحسب محجوزة (الماكسيموم ${config.bot.maxBookingsPerDay} في النهار).</p></section>

<section><h3>⛔ أيام مسكّرة</h3>
<form method="post" action="/admin/block"><input type="date" name="date" required> <input name="note" placeholder="ملاحظة (اختياري)"> <button>سكّر</button></form>
<p>${blocked.map((d) => `<span class="tag cancelled">${esc(d.date)} ${esc(d.note)}</span> <form method="post" action="/admin/unblock"><input type="hidden" name="date" value="${esc(d.date)}"><button>✕</button></form>`).join(" ") || "<span class='small'>حتى نهار</span>"}</p></section>

<section><h3>💬 المحادثات</h3><table>
<tr><th>الزبون</th><th>المنصة</th><th>آخر ميساج</th><th>وقت</th><th>البوت</th></tr>
${convs
  .map((c) => {
    const paused = c.paused_until > Date.now();
    return `<tr><td><a href="/admin/c/${encodeURIComponent(c.user_key)}">${esc(c.name ?? c.psid)}</a></td><td>${c.platform}</td>
<td>${esc((c.last_msg ?? "").slice(0, 80))}</td><td class="small">${fmt(c.last_seen)}</td>
<td>${paused ? `⏸️ حتى ${fmt(c.paused_until)}` : "🟢"}</td></tr>`;
  })
  .join("")}</table></section>`,
    ),
  );
});

admin.get("/c/:key", (req, res) => {
  const key = req.params.key;
  const u = getUser(key);
  if (!u) return res.status(404).send("Ma kaynch");
  const paused = u.paused_until > Date.now();
  const msgs = getHistory(key, 300);
  res.send(
    page(
      u.name ?? key,
      `<section><h3>${esc(u.name ?? u.psid)} <span class="small">(${u.platform})</span></h3>
<p>${paused ? `⏸️ البوت ساكت حتى ${fmt(u.paused_until)}` : "🟢 البوت يردّ"}
<form method="post" action="/admin/c/${encodeURIComponent(key)}/${paused ? "resume" : "pause"}"><button>${paused ? "رجّع البوت" : "سكّت البوت (نردّ أنا)"}</button></form></p>
${msgs.map((m) => `<div class="msg ${m.author}"><div>${esc(m.content)}</div><div class="small">${m.author} · ${fmt(m.created_at)}</div></div>`).join("")}
<form method="post" action="/admin/c/${encodeURIComponent(key)}/send" style="display:flex;gap:8px;margin-top:12px">
<input name="text" placeholder="اكتبي ردّ (يتبعث باسم الصفحة)" style="flex:1" required><button>ابعث</button></form>
<p class="small">ملاحظة: Meta تسمح بالرد غير في 24 ساعة من آخر ميساج تاع الزبون.</p></section>`,
    ),
  );
});

admin.post("/c/:key/pause", (req, res) => {
  pauseUser(req.params.key, 24 * 365);
  res.redirect(`/admin/c/${encodeURIComponent(req.params.key)}`);
});
admin.post("/c/:key/resume", (req, res) => {
  resumeUser(req.params.key);
  res.redirect(`/admin/c/${encodeURIComponent(req.params.key)}`);
});
admin.post("/c/:key/send", async (req, res) => {
  const u = getUser(req.params.key);
  const text = (req.body.text ?? "").trim();
  if (u && text) {
    try {
      await sendText(u.platform, u.psid, text);
      addMessage(u.user_key, "assistant", "human", text);
      pauseUser(u.user_key, config.bot.humanPauseHours);
    } catch (e) {
      return res.status(500).send(page("Erreur", `<section>❌ ${esc(e.message)}</section>`));
    }
  }
  res.redirect(`/admin/c/${encodeURIComponent(req.params.key)}`);
});
admin.post("/booking/:id", (req, res) => {
  if (["pending", "confirmed", "cancelled"].includes(req.body.status)) setBookingStatus(Number(req.params.id), req.body.status);
  res.redirect("/admin");
});
admin.post("/block", (req, res) => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(req.body.date ?? "")) blockDate(req.body.date, req.body.note);
  res.redirect("/admin");
});
admin.post("/unblock", (req, res) => {
  unblockDate(req.body.date);
  res.redirect("/admin");
});
admin.post("/toggle", (req, res) => {
  config.bot.enabled = !config.bot.enabled;
  res.redirect("/admin");
});

