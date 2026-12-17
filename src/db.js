// Qa3idat el bayanat (SQLite mdakhla f Node, ma tehtajch tinstalli walou)
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { config } from "./config.js";

fs.mkdirSync(path.dirname(config.paths.db), { recursive: true });
export const db = new DatabaseSync(config.paths.db);

db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS users (
  user_key TEXT PRIMARY KEY,         -- "facebook:PSID" wela "instagram:IGSID"
  platform TEXT NOT NULL,
  psid TEXT NOT NULL,
  name TEXT,
  paused_until INTEGER DEFAULT 0,    -- l'bot yseket hta l'had l'wa9t
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_key TEXT NOT NULL,
  role TEXT NOT NULL,                -- user | assistant
  author TEXT NOT NULL DEFAULT 'bot',-- client | bot | human
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_user ON messages(user_key, id);
CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_key TEXT NOT NULL,
  full_name TEXT, phone TEXT, service TEXT, event_date TEXT,
  location TEXT, details TEXT,
  status TEXT NOT NULL DEFAULT 'pending',  -- pending | confirmed | cancelled
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS blocked_dates (
  date TEXT PRIMARY KEY,             -- YYYY-MM-DD
  note TEXT
);
CREATE TABLE IF NOT EXISTS seen_mids (
  mid TEXT PRIMARY KEY,
  kind TEXT NOT NULL,                -- in | out
  created_at INTEGER NOT NULL
);
`);

const now = () => Date.now();

export function upsertUser(userKey, platform, psid) {
  db.prepare(
    `INSERT INTO users (user_key, platform, psid, created_at, last_seen) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_key) DO UPDATE SET last_seen = excluded.last_seen`,
  ).run(userKey, platform, psid, now(), now());
  return getUser(userKey);
}

export const getUser = (userKey) => db.prepare(`SELECT * FROM users WHERE user_key = ?`).get(userKey);

export const setUserName = (userKey, name) =>
  db.prepare(`UPDATE users SET name = ? WHERE user_key = ?`).run(name, userKey);

export const pauseUser = (userKey, hours) =>
  db.prepare(`UPDATE users SET paused_until = ? WHERE user_key = ?`).run(now() + hours * 3600_000, userKey);

export const resumeUser = (userKey) => db.prepare(`UPDATE users SET paused_until = 0 WHERE user_key = ?`).run(userKey);

export const isPaused = (userKey) => (getUser(userKey)?.paused_until ?? 0) > now();

export function addMessage(userKey, role, author, content) {
  db.prepare(`INSERT INTO messages (user_key, role, author, content, created_at) VALUES (?, ?, ?, ?, ?)`).run(
    userKey, role, author, content, now(),
  );
}

export function getHistory(userKey, limit) {
  return db
    .prepare(`SELECT role, author, content, created_at FROM messages WHERE user_key = ? ORDER BY id DESC LIMIT ?`)
    .all(userKey, limit)
    .reverse();
}

// Dedup: Meta ybe3th nafs l'event marrtin ahyanan
export function markMid(mid, kind) {
  const r = db.prepare(`INSERT OR IGNORE INTO seen_mids (mid, kind, created_at) VALUES (?, ?, ?)`).run(mid, kind, now());
  return r.changes > 0; // true = jdid
}
export const getMidKind = (mid) => db.prepare(`SELECT kind FROM seen_mids WHERE mid = ?`).get(mid)?.kind;

export function cleanupMids() {
  db.prepare(`DELETE FROM seen_mids WHERE created_at < ?`).run(now() - 7 * 86400_000);
}

export function addBooking(b) {
  const r = db
    .prepare(
      `INSERT INTO bookings (user_key, full_name, phone, service, event_date, location, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(b.user_key, b.full_name, b.phone, b.service, b.event_date, b.location, b.details ?? "", now());
  return Number(r.lastInsertRowid);
}

export const listBookings = () => db.prepare(`SELECT * FROM bookings ORDER BY id DESC LIMIT 300`).all();
export const setBookingStatus = (id, status) =>
  db.prepare(`UPDATE bookings SET status = ? WHERE id = ?`).run(status, id);

export function dayStatus(date) {
  const blocked = db.prepare(`SELECT note FROM blocked_dates WHERE date = ?`).get(date);
  const confirmed = db
    .prepare(`SELECT COUNT(*) AS n FROM bookings WHERE event_date = ? AND status = 'confirmed'`)
    .get(date).n;
  const pending = db
    .prepare(`SELECT COUNT(*) AS n FROM bookings WHERE event_date = ? AND status = 'pending'`)
    .get(date).n;
  return { blocked: !!blocked, blockedNote: blocked?.note ?? null, confirmed, pending };
}

export const listBlocked = () => db.prepare(`SELECT * FROM blocked_dates ORDER BY date`).all();
export const blockDate = (date, note) =>
  db.prepare(`INSERT OR REPLACE INTO blocked_dates (date, note) VALUES (?, ?)`).run(date, note ?? "");
export const unblockDate = (date) => db.prepare(`DELETE FROM blocked_dates WHERE date = ?`).run(date);

export function listConversations() {
  return db
    .prepare(
      `SELECT u.*, (SELECT content FROM messages m WHERE m.user_key = u.user_key ORDER BY id DESC LIMIT 1) AS last_msg
       FROM users u ORDER BY last_seen DESC LIMIT 200`,
    )
    .all();
}
