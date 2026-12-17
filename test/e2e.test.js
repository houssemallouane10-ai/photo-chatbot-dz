// Test complet bla internet: Meta, Claude w Whisper kamel "mock"
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const APP_SECRET = "test_secret";
const PAGE_ID = "111";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const claudeCalls = [];
const graphCalls = [];
const sttCalls = [];
let claudeScript = []; // les réponses li Claude (mock) yrajja3hom
let mock, server, port, botPort, tmp;

function listen(srv) {
  return new Promise((r) => srv.listen(0, "127.0.0.1", () => r(srv.address().port)));
}

function readBody(req) {
  return new Promise((r) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => r(Buffer.concat(chunks)));
  });
}

const msg = (content, stop_reason = "end_turn") => ({
  id: "msg_" + crypto.randomUUID(), type: "message", role: "assistant", model: "claude-opus-5-5",
  content, stop_reason, stop_details: null, usage: { input_tokens: 10, output_tokens: 10 },
});

before(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bot-"));
  mock = http.createServer(async (req, res) => {
    const body = await readBody(req);
    const json = (o) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
    if (req.url.startsWith("/v1/messages")) {
      const b = JSON.parse(body);
      claudeCalls.push({ body: b, headers: req.headers });
      const next = claudeScript.shift() ?? msg([{ type: "text", text: "مرحبا بيك 😊" }]);
      return json(typeof next === "function" ? next(b) : next);
    }
    if (req.url.startsWith("/stt/audio/transcriptions")) {
      sttCalls.push({ headers: req.headers, size: body.length, text: body.toString("latin1") });
      return json({ text: "سلام عليكم شحال الprix تاع mariage" });
    }
    if (req.url.startsWith("/files/voice.mp4")) {
      res.writeHead(200, { "content-type": "audio/mp4" });
      return res.end(Buffer.alloc(2000, 1));
    }
    if (req.url.startsWith("/files/photo.jpg")) {
      res.writeHead(200, { "content-type": "image/jpeg" });
      return res.end(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]));
    }
    if (req.url.startsWith("/v23.0/")) {
      const parsed = body.length ? JSON.parse(body) : null;
      graphCalls.push({ method: req.method, url: req.url, body: parsed, auth: req.headers.authorization });
      if (req.method === "GET") return json({ first_name: "Amina", last_name: "B" });
      if (parsed?.message && parsed?.recipient) {
        const id = "out_" + graphCalls.length;
        graphCalls.at(-1).returnedId = id;
        return json({ recipient_id: parsed.recipient.id ?? "PSID_FROM_COMMENT", message_id: id });
      }
      return json({ success: true, id: "c_" + graphCalls.length });
    }
    res.writeHead(404); res.end();
  });
  port = await listen(mock);

  const probe = http.createServer(); botPort = await listen(probe); probe.close();
  server = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "src/index.js"], {
    env: {
      PATH: process.env.PATH,
      PORT: String(botPort),
      ANTHROPIC_API_KEY: "sk-test",
      ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}`,
      META_GRAPH_BASE: `http://127.0.0.1:${port}`,
      META_VERIFY_TOKEN: "verifyme",
      META_APP_SECRET: APP_SECRET,
      META_PAGE_ACCESS_TOKEN: "PAGE_TOKEN",
      META_PAGE_ID: PAGE_ID,
      META_IG_ACCOUNT_ID: "222",
      STT_PROVIDER: "groq",
      GROQ_API_KEY: "gsk-test",
      STT_BASE_URL: `http://127.0.0.1:${port}/stt`,
      DEBOUNCE_MS: "300",
      DB_PATH: path.join(tmp, "bot.db"),
      ADMIN_PASSWORD: "pw",
      NO_PROXY: "*",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", (d) => process.env.DEBUG && process.stdout.write(d));
  server.stderr.on("data", (d) => process.stderr.write(d));
  for (let i = 0; i < 50; i++) {
    try { await fetch(`http://127.0.0.1:${botPort}/`); break; } catch { await sleep(100); }
  }
});

after(() => { server?.kill(); mock?.close(); });

async function post(payload, { sign = true } = {}) {
  const raw = JSON.stringify(payload);
  const sig = "sha256=" + crypto.createHmac("sha256", APP_SECRET).update(raw).digest("hex");
  return fetch(`http://127.0.0.1:${botPort}/webhook`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(sign ? { "x-hub-signature-256": sig } : {}) },
    body: raw,
  });
}

const messaging = (object, ev) => ({ object, entry: [{ id: PAGE_ID, time: Date.now(), messaging: [ev] }] });
const sent = () => graphCalls.filter((c) => c.body?.message?.text);

test("verification ta3 webhook", async () => {
  const ok = await fetch(`http://127.0.0.1:${botPort}/webhook?hub.mode=subscribe&hub.verify_token=verifyme&hub.challenge=42`);
  assert.equal(await ok.text(), "42");
  const bad = await fetch(`http://127.0.0.1:${botPort}/webhook?hub.mode=subscribe&hub.verify_token=no&hub.challenge=42`);
  assert.equal(bad.status, 403);
});

test("signature ghalta → 401", async () => {
  const r = await post(messaging("page", {}), { sign: false });
  assert.equal(r.status, 401);
});

test("messages mta3ددين + foval → rad wahed b outil + 2 bulles", async () => {
  claudeScript = [
    msg([{ type: "tool_use", id: "tu_1", name: "check_availability", input: { date: "2099-08-15" } }], "tool_use"),
    msg([{ type: "text", text: "وعليكم السلام 😊 الdate فارغة!\n---\nPack Gold بـ 120 000 DA" }]),
  ];
  const before = claudeCalls.length;
  await post(messaging("page", { sender: { id: "U1" }, recipient: { id: PAGE_ID }, timestamp: 1, message: { mid: "m1", text: "سلام" } }));
  await post(messaging("page", {
    sender: { id: "U1" }, recipient: { id: PAGE_ID }, timestamp: 2,
    message: { mid: "m2", attachments: [{ type: "audio", payload: { url: `http://127.0.0.1:${port}/files/voice.mp4` } }] },
  }));
  // duplicate: Meta y3awed yb3ath
  await post(messaging("page", { sender: { id: "U1" }, recipient: { id: PAGE_ID }, timestamp: 1, message: { mid: "m1", text: "سلام" } }));
  await sleep(2500);

  assert.equal(sttCalls.length, 1, "foval wahed tbadda");
  assert.match(sttCalls[0].text, /whisper-large-v3/);
  assert.equal(claudeCalls.length - before, 2, "2 appels Claude (tool loop)");

  const first = claudeCalls[before];
  assert.equal(first.body.model, "claude-opus-5-5");
  assert.equal(first.body.fallbacks, "default");
  assert.match(first.headers["anthropic-beta"], /server-side-fallback-2026-07-01/);
  assert.equal(first.body.output_config.effort, "low");
  assert.deepEqual(first.body.system[0].cache_control, { type: "ephemeral" });
  assert.match(first.body.system[0].text, /Pack Gold/);
  const msgs = first.body.messages;
  assert.equal(msgs.at(-1).role, "system");
  assert.match(msgs.at(-1).content, /fovals/);
  const userText = msgs.at(-2).content.map((b) => b.text).join("\n");
  assert.match(userText, /سلام/);
  assert.match(userText, /🎤 سلام عليكم شحال/);

  const second = claudeCalls[before + 1].body.messages;
  const tr = second.at(-1).content[0];
  assert.equal(tr.type, "tool_result");
  assert.equal(JSON.parse(tr.content).available, true);

  const texts = sent().filter((c) => c.body.recipient.id === "U1").map((c) => c.body.message.text);
  assert.deepEqual(texts, ["وعليكم السلام 😊 الdate فارغة!", "Pack Gold بـ 120 000 DA"]);
  assert.equal(graphCalls.find((c) => c.url.includes("/messages")).auth, "Bearer PAGE_TOKEN");
});

test("booking: numéro ghalet → erreur, mlih → tsajjel", async () => {
  claudeScript = [
    msg([{ type: "tool_use", id: "tu_2", name: "save_booking_request", input: { full_name: "Amina B", phone: "12345", service: "Mariage Gold", event_date: "2099-08-15", location: "Alger", details: "" } }], "tool_use"),
    msg([{ type: "tool_use", id: "tu_3", name: "save_booking_request", input: { full_name: "Amina B", phone: "+213 555 12 34 56", service: "Mariage Gold", event_date: "2099-08-15", location: "Alger", details: "" } }], "tool_use"),
    msg([{ type: "text", text: "تسجّل الحجز ✨" }]),
  ];
  const before = claudeCalls.length;
  await post(messaging("page", { sender: { id: "U1" }, recipient: { id: PAGE_ID }, timestamp: 3, message: { mid: "m3", text: "Amina B 0555123456" } }));
  await sleep(1500);
  const calls = claudeCalls.slice(before);
  assert.equal(calls.length, 3);
  const err = calls[1].body.messages.at(-1).content[0];
  assert.equal(err.is_error, true);
  const ok = JSON.parse(calls[2].body.messages.at(-1).content[0].content);
  assert.equal(ok.ok, true);
  // history: les messages l9dam rahom texte
  assert.equal(calls[0].body.messages[0].role, "user");

  const res = await fetch(`http://127.0.0.1:${botPort}/admin`, { headers: { authorization: "Basic " + Buffer.from("a:pw").toString("base64") } });
  const html = await res.text();
  assert.match(html, /0555123456/);
  const noauth = await fetch(`http://127.0.0.1:${botPort}/admin`);
  assert.equal(noauth.status, 401);
});

test("l'photographe radet b yedha → l'bot yseket", async () => {
  await post(messaging("page", { sender: { id: PAGE_ID }, recipient: { id: "U2" }, timestamp: 4, message: { mid: "human_1", is_echo: true, text: "مرحبا أختي نعيطلك" } }));
  await sleep(2300);
  const before = claudeCalls.length;
  await post(messaging("page", { sender: { id: "U2" }, recipient: { id: PAGE_ID }, timestamp: 5, message: { mid: "m4", text: "ok merci" } }));
  await sleep(1000);
  assert.equal(claudeCalls.length, before, "bot ma jawebch");
});

test("echo ta3 l'bot rouhou ma ysakkatch", async () => {
  // out_* ids rahom msajjlin ki l'bot yb3ath
  const outId = sent().filter((c) => c.body.recipient.id === "U1").at(-1).returnedId;
  assert.ok(outId);
  await post(messaging("page", { sender: { id: PAGE_ID }, recipient: { id: "U1" }, timestamp: 6, message: { mid: outId, is_echo: true, text: "تسجّل الحجز ✨" } }));
  await sleep(2300);
  const before = claudeCalls.length;
  await post(messaging("page", { sender: { id: "U1" }, recipient: { id: PAGE_ID }, timestamp: 7, message: { mid: "m5", text: "chokran" } }));
  await sleep(1000);
  assert.equal(claudeCalls.length, before + 1, "bot ma zalch yrod");
});

test("Instagram: tswira", async () => {
  const before = claudeCalls.length;
  await post(messaging("instagram", {
    sender: { id: "IG1" }, recipient: { id: "222" }, timestamp: 8,
    message: { mid: "ig1", attachments: [{ type: "image", payload: { url: `http://127.0.0.1:${port}/files/photo.jpg` } }] },
  }));
  await sleep(1200);
  const call = claudeCalls[before];
  assert.ok(call);
  const img = call.body.messages.at(-2).content.find((b) => b.type === "image");
  assert.equal(img.source.media_type, "image/jpeg");
  assert.match(call.body.messages.at(-1).content, /Instagram/);
});

test("commentaire 'prix' → rad public + privé", async () => {
  claudeScript = [msg([{ type: "text", text: JSON.stringify({ reply_publicly: true, public_reply: "بعثنالك في الخاص 💌", send_private_message: true, private_message: "مرحبا! Pack Silver بـ 65 000 DA" }) }])];
  const g0 = graphCalls.length;
  await post({ object: "page", entry: [{ id: PAGE_ID, changes: [{ field: "feed", value: { item: "comment", verb: "add", comment_id: "PC_1", post_id: "P_1", parent_id: "P_1", message: "prix?", from: { id: "X9", name: "Sara" } } }] }] });
  await sleep(800);
  const calls = graphCalls.slice(g0);
  assert.ok(calls.find((c) => c.url.includes("PC_1/comments") && c.body.message.includes("الخاص")));
  assert.ok(calls.find((c) => c.body?.recipient?.comment_id === "PC_1"));
  const last = claudeCalls.at(-1).body;
  assert.equal(last.output_config.format.type, "json_schema");
});
