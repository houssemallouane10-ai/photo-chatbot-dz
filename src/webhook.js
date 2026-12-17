// Ystqbel les events ta3 Meta (messages, fovals, tsawer, commentaires) w yrod
import { config } from "./config.js";
import {
  addMessage, getHistory, getMidKind, isPaused, markMid, pauseUser, setUserName, upsertUser,
} from "./db.js";
import { FALLBACK_REPLY, generateReply, handleCommentAI } from "./brain.js";
import {
  downloadAttachment, getProfileName, privateReply, replyToComment, senderAction, sendText,
} from "./meta.js";
import { sttEnabled, transcribe } from "./transcribe.js";
import { notifyOwner } from "./notify.js";

const LIKE_STICKERS = new Set([369239263222822, 369239343222814, 369239383222810]);
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Queue: nejma3 les messages ta3 kol client (debounce) ----------
const queues = new Map();

export function enqueue(platform, psid, item) {
  const key = `${platform}:${psid}`;
  let q = queues.get(key);
  if (!q) {
    q = { platform, psid, items: [], timer: null, running: false };
    queues.set(key, q);
  }
  q.items.push(item);
  clearTimeout(q.timer);
  q.timer = setTimeout(() => flush(key), config.bot.debounceMs);
}

async function flush(key) {
  const q = queues.get(key);
  if (!q || q.running || q.items.length === 0) return;
  q.running = true;
  const items = q.items.splice(0);
  try {
    await processBatch(key, q.platform, q.psid, items);
  } catch (e) {
    console.error(`[bot] ${key}: ${e.stack ?? e.message}`);
  } finally {
    q.running = false;
    if (q.items.length) {
      clearTimeout(q.timer);
      q.timer = setTimeout(() => flush(key), 500);
    } else {
      queues.delete(key);
    }
  }
}

// ---------- Traitement ----------
async function itemToContent(item) {
  // Yrajja3 { blocks: [...content blocks Claude], log: "texte l'historique", voice: bool }
  switch (item.type) {
    case "text":
      return { blocks: [{ type: "text", text: item.text }], log: item.text };

    case "audio": {
      if (!sttEnabled()) {
        return { blocks: [{ type: "text", text: "🎤 [b3ath foval — transcription ma khedmach]" }], log: "🎤 [foval]", voice: true };
      }
      try {
        const { buffer, contentType } = await downloadAttachment(item.url);
        const text = await transcribe(buffer, contentType);
        const t = text ? `🎤 ${text}` : "🎤 [foval fargh wela ma yetsma3ch]";
        return { blocks: [{ type: "text", text: t }], log: t, voice: true };
      } catch (e) {
        console.error(`[stt] ${e.message}`);
        const t = "🎤 [b3ath foval bessah ma tqrach — tlob mennou b lotf y3awed wela ykteb]";
        return { blocks: [{ type: "text", text: t }], log: "🎤 [foval ma tqrach]", voice: true };
      }
    }

    case "image": {
      try {
        const { buffer, contentType } = await downloadAttachment(item.url, 5 * 1024 * 1024);
        const mt = IMAGE_TYPES.has(contentType) ? contentType : "image/jpeg";
        return {
          blocks: [
            { type: "image", source: { type: "base64", media_type: mt, data: buffer.toString("base64") } },
            { type: "text", text: "[📷 l'client b3ath had t-tswira]" },
          ],
          log: "[📷 b3ath tswira]",
        };
      } catch (e) {
        console.error(`[image] ${e.message}`);
        return { blocks: [{ type: "text", text: "[📷 b3ath tswira (ma tqratch)]" }], log: "[📷 tswira]" };
      }
    }

    case "note":
      return { blocks: [{ type: "text", text: item.text }], log: item.text };

    default:
      return null;
  }
}

async function processBatch(userKey, platform, psid, items) {
  const user = upsertUser(userKey, platform, psid);
  const historyRows = getHistory(userKey, config.bot.historyLimit);

  const silent = !config.bot.enabled || isPaused(userKey);
  if (!silent) {
    senderAction(psid, "mark_seen");
    senderAction(psid, "typing_on");
  }

  const content = [];
  const logs = [];
  let hasVoice = false;
  for (const item of items) {
    const c = await itemToContent(item);
    if (!c) continue;
    content.push(...c.blocks);
    logs.push(c.log);
    if (c.voice) hasVoice = true;
  }
  if (!content.length) return;
  addMessage(userKey, "user", "client", logs.join("\n"));

  if (silent) {
    console.log(`[bot] ${userKey} en pause — message msajjel bla rad`);
    return;
  }

  let name = user?.name;
  if (!name) {
    name = await getProfileName(platform, psid);
    if (name) setUserName(userKey, name);
  }

  let reply;
  try {
    reply = await generateReply({ userKey, platform, name, content, hasVoice, historyRows });
  } catch (e) {
    console.error(`[claude] ${e.message}`);
    reply = { text: FALLBACK_REPLY, transferred: false };
    await notifyOwner(`⚠️ L'bot ma qderch yrod 3la ${name ?? userKey} (${platform}): ${e.message}`);
  }

  const bubbles = reply.text
    .split(/^\s*---\s*$/m)
    .map((s) => s.trim())
    .filter(Boolean);
  for (let i = 0; i < bubbles.length; i++) {
    if (i > 0) {
      senderAction(psid, "typing_on");
      await sleep(Math.min(2500, 600 + bubbles[i].length * 15)); // ybanlou kima insan ykteb
    }
    await sendText(platform, psid, bubbles[i]);
  }
  addMessage(userKey, "assistant", "bot", bubbles.join("\n---\n"));
  if (reply.refused) {
    pauseUser(userKey, config.bot.humanPauseHours);
    await notifyOwner(`⚠️ L'bot ma jawebch ${name ?? userKey} (${platform}) — chouf l'conversation.`);
  }
}

// ---------- Echo: l'photographe radet b yedha men l'inbox ----------
async function handleEcho(platform, ev) {
  const psid = ev.recipient?.id;
  const mid = ev.message?.mid;
  if (!psid || !mid) return;
  await sleep(2000); // nestnaw sendText ysajjel l'mid ta3na
  if (getMidKind(mid) === "out") return; // hada message ta3 l'bot
  if (!markMid(mid, "echo")) return;
  const userKey = `${platform}:${psid}`;
  upsertUser(userKey, platform, psid);
  const text = ev.message.text ?? (ev.message.attachments?.length ? "[b3athet fichier]" : "");
  if (text) addMessage(userKey, "assistant", "human", text);
  pauseUser(userKey, config.bot.humanPauseHours);
  console.log(`[bot] L'photographe radet 3la ${userKey} → l'bot yseket ${config.bot.humanPauseHours}h`);
}

// ---------- Messages ----------
function handleMessaging(platform, ev) {
  const psid = ev.sender?.id;
  if (!psid) return;

  if (ev.message?.is_echo) {
    handleEcho(platform, ev).catch((e) => console.error(`[echo] ${e.message}`));
    return;
  }
  if (psid === config.meta.pageId || psid === config.meta.igAccountId) return;

  if (ev.postback) {
    if (!markMid(`pb:${psid}:${ev.timestamp}`, "in")) return;
    enqueue(platform, psid, { type: "text", text: ev.postback.title || ev.postback.payload || "Get started" });
    return;
  }

  const m = ev.message;
  if (!m || m.is_deleted || !m.mid) return;
  if (!markMid(m.mid, "in")) return; // déjà traité

  if (m.is_unsupported) {
    enqueue(platform, psid, { type: "note", text: "[b3ath message ma yetqrach]" });
    return;
  }
  if (m.reply_to?.story) {
    enqueue(platform, psid, { type: "note", text: "[rad 3la story ta3 l'page]" });
  }
  if (m.text) {
    enqueue(platform, psid, { type: "text", text: m.text });
  }
  if (m.sticker_id && LIKE_STICKERS.has(Number(m.sticker_id))) {
    enqueue(platform, psid, { type: "text", text: "👍" });
    return;
  }
  for (const a of m.attachments ?? []) {
    const url = a.payload?.url;
    switch (a.type) {
      case "audio":
        if (url) enqueue(platform, psid, { type: "audio", url });
        break;
      case "image":
        if (m.sticker_id) enqueue(platform, psid, { type: "note", text: "[b3ath sticker]" });
        else if (url) enqueue(platform, psid, { type: "image", url });
        break;
      case "video":
        enqueue(platform, psid, { type: "note", text: "[b3ath vidéo]" });
        break;
      case "file":
        enqueue(platform, psid, { type: "note", text: "[b3ath fichier]" });
        break;
      case "story_mention":
        enqueue(platform, psid, { type: "note", text: "[mentionna f story ta3ou — chkorou]" });
        break;
      case "share":
      case "ig_reel":
      case "reel":
      case "ig_post":
        enqueue(platform, psid, { type: "note", text: "[partaga publication/reel]" });
        break;
      case "fallback":
      case "template":
        if (a.title) enqueue(platform, psid, { type: "note", text: `[partaga lien: ${a.title}]` });
        break;
      default:
        enqueue(platform, psid, { type: "note", text: `[b3ath ${a.type}]` });
    }
  }
}

// ---------- Commentaires ----------
async function handleComment(platform, { commentId, text, fromId, author }) {
  if (!config.bot.commentReplies || !config.bot.enabled) return;
  if (!commentId || !text) return;
  if (fromId === config.meta.pageId || fromId === config.meta.igAccountId) return;
  if (!markMid(`comment:${commentId}`, "in")) return;

  const d = await handleCommentAI({ platform, text, author });
  if (!d) return;
  console.log(`[comment] ${platform} "${text}" → ${JSON.stringify(d)}`);
  if (d.reply_publicly && d.public_reply.trim()) {
    await replyToComment(platform, commentId, d.public_reply.trim()).catch((e) => console.error(`[comment] ${e.message}`));
  }
  if (d.send_private_message && d.private_message.trim()) {
    try {
      const r = await privateReply(commentId, d.private_message.trim());
      if (r.message_id) markMid(r.message_id, "out");
      if (r.recipient_id) {
        const key = `${platform}:${r.recipient_id}`;
        upsertUser(key, platform, r.recipient_id);
        addMessage(key, "user", "client", `[3allaq 3la publication: "${text}"]`);
        addMessage(key, "assistant", "bot", d.private_message.trim());
      }
    } catch (e) {
      console.error(`[comment] private reply: ${e.message}`);
    }
  }
}

// ---------- Point d'entrée ----------
export function handleWebhook(body) {
  const platform = body.object === "instagram" ? "instagram" : body.object === "page" ? "facebook" : null;
  if (!platform) return;

  for (const entry of body.entry ?? []) {
    for (const ev of entry.messaging ?? []) {
      try {
        handleMessaging(platform, ev);
      } catch (e) {
        console.error(`[webhook] ${e.message}`);
      }
    }
    for (const ch of entry.changes ?? []) {
      const v = ch.value ?? {};
      let c = null;
      if (platform === "facebook" && ch.field === "feed" && v.item === "comment" && v.verb === "add") {
        if (v.parent_id && v.parent_id !== v.post_id) continue; // rad 3la commentaire: nkhalliwh
        c = { commentId: v.comment_id, text: v.message, fromId: v.from?.id, author: v.from?.name };
      } else if (platform === "instagram" && ch.field === "comments") {
        if (v.parent_id) continue;
        c = { commentId: v.id, text: v.text, fromId: v.from?.id, author: v.from?.username };
      }
      if (c) handleComment(platform, c).catch((e) => console.error(`[comment] ${e.message}`));
    }
  }
}

export const _test = { queues, flush };
