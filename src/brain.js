// L'mokh ta3 l'bot: yjib l'historique, yahder m3a Claude, yesta3mel les outils, w yrajja3 l'jawab
import fs from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config.js";
import { getHistory } from "./db.js";
import { PERSONA } from "./prompt.js";
import { TOOLS, runTool } from "./tools.js";

const client = new Anthropic({ maxRetries: 3, timeout: 120_000 });

export const HUMAN_PREFIX = "[المصوّرة ردّت بنفسها]";
export const FALLBACK_REPLY = "سمحلي ما فهمتش مليح 🙏 المصوّرة راح تشوف الميساج تاعك و تردّلك في أقرب وقت.";

function systemBlocks() {
  let knowledge = "";
  try {
    knowledge = fs.readFileSync(config.paths.knowledge, "utf8").replace(/<!--[\s\S]*?-->/g, "").trim();
  } catch {
    knowledge = "(ma kaynach informations)";
  }
  // Cache: nafs l'texte f kol requête → Claude yqra-h men l'cache (arkhas w asra3)
  return [
    {
      type: "text",
      text: `${PERSONA}\n\n# معلومات البيزنس (المصدر الوحيد للprix و الخدمات)\n\n${knowledge}`,
      cache_control: { type: "ephemeral" },
    },
  ];
}

function contextNote({ platform, name, hasVoice }) {
  const tz = config.bot.timezone;
  const now = new Date();
  const date = new Intl.DateTimeFormat("fr-FR", { timeZone: tz, dateStyle: "full" }).format(now);
  const iso = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const time = new Intl.DateTimeFormat("fr-FR", { timeZone: tz, timeStyle: "short" }).format(now);
  return [
    `Contexte (machi men l'client): lyoum ${date} (${iso}), sa3a ${time} (Algérie).`,
    `Plateforme: ${platform === "instagram" ? "Instagram" : "Facebook Messenger"}.`,
    name ? `Ism l'compte ta3 l'client: ${name} (ynajem ykoun machi ismou l'hqiqi).` : "",
    hasVoice ? "L'client b3ath fovals: les textes li fihom 🎤 rahom transcription automatique." : "",
  ]
    .filter(Boolean)
    .join("\n");
}

// Historique → messages ta3 Claude (ghir texte: les tsawer l'9dam ma n3awdouch nab3thouhom)
function historyToMessages(rows) {
  const msgs = [];
  for (const r of rows) {
    const text = r.author === "human" ? `${HUMAN_PREFIX} ${r.content}` : r.content;
    const last = msgs[msgs.length - 1];
    if (last && last.role === r.role) last.content += `\n${text}`;
    else msgs.push({ role: r.role, content: text });
  }
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  return msgs;
}

async function callClaude(messages) {
  const params = {
    model: config.claude.model,
    max_tokens: 16000,
    system: systemBlocks(),
    tools: TOOLS,
    output_config: { effort: config.claude.effort },
    cache_control: { type: "ephemeral" },
    messages,
  };
  if (config.claude.useFallbacks) {
    return client.beta.messages.create({
      ...params,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
  }
  return client.messages.create(params);
}

/**
 * @param {object} p
 * @param {string} p.userKey
 * @param {"facebook"|"instagram"} p.platform
 * @param {string|null} p.name
 * @param {Array} p.content   content blocks ta3 l'message l'jdid (text + image)
 * @param {boolean} p.hasVoice
 * @param {Array} [p.historyRows] ila ma t3atach, njibouha men la base
 * @returns {Promise<{ text: string, transferred: boolean }>}
 */
export async function generateReply({ userKey, platform, name, content, hasVoice, historyRows }) {
  const rows = historyRows ?? getHistory(userKey, config.bot.historyLimit);
  const messages = [
    ...historyToMessages(rows),
    { role: "user", content },
    { role: "system", content: contextNote({ platform, name, hasVoice }) },
  ];

  const texts = [];
  let transferred = false;
  for (let step = 0; step < 6; step++) {
    const res = await callClaude(messages);

    if (res.stop_reason === "refusal") {
      console.warn(`[brain] refusal (${res.stop_details?.category ?? "?"}) pour ${userKey}`);
      return { text: FALLBACK_REPLY, transferred: false, refused: true };
    }

    for (const b of res.content) if (b.type === "text" && b.text.trim()) texts.push(b.text.trim());

    if (res.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: res.content });
      continue;
    }
    if (res.stop_reason !== "tool_use") break;

    messages.push({ role: "assistant", content: res.content });
    const results = [];
    for (const b of res.content) {
      if (b.type !== "tool_use") continue;
      let out;
      try {
        out = await runTool(b.name, b.input ?? {}, { userKey, platform });
        if (b.name === "transfer_to_human" && out.ok) transferred = true;
      } catch (e) {
        out = { error: e.message };
      }
      console.log(`[tool] ${b.name} ${JSON.stringify(b.input)} → ${JSON.stringify(out)}`);
      results.push({
        type: "tool_result",
        tool_use_id: b.id,
        content: JSON.stringify(out),
        ...(out.error ? { is_error: true } : {}),
      });
    }
    messages.push({ role: "user", content: results });
  }

  const text = texts.join("\n\n").trim();
  return { text: text || FALLBACK_REPLY, transferred };
}

// Les commentaires: ynajem yrod public + yb3ath message f l'privé
const COMMENT_SCHEMA = {
  type: "object",
  properties: {
    reply_publicly: { type: "boolean" },
    public_reply: { type: "string" },
    send_private_message: { type: "boolean" },
    private_message: { type: "string" },
  },
  required: ["reply_publicly", "public_reply", "send_private_message", "private_message"],
  additionalProperties: false,
};

export async function handleCommentAI({ platform, text, author }) {
  const instructions = `Wahed 3allaq 3la publication ta3 l'page (${platform}).
Commentaire men "${author ?? "?"}": """${text}"""

Qarrer:
- Ila ysaqsi 3la prix / disponibilité / réservation / ma3loumat: rod public b jomla qsira w lotf (bla prix f l'public), w b3athlou private_message fih jawab kamel b ddarja (prix ila kayen f les infos) + so2al 3la la date.
- Ila compliment (ex "ma chaa allah", "😍", "top"): rod public b chokr qsir, bla private.
- Ila spam, insulte, wela haja ma 3andhach 3la9a: reply_publicly=false w send_private_message=false.
- Public reply: jomla wahda, b ddarja, emoji wahed maximum. Ma t3awedch nafs l'jomla dima, beddel.
- Ila ma kach private, khalli private_message vide.`;

  const params = {
    model: config.claude.model,
    max_tokens: 4000,
    system: systemBlocks(),
    output_config: {
      effort: "low",
      format: { type: "json_schema", schema: COMMENT_SCHEMA },
    },
    messages: [{ role: "user", content: instructions }],
  };
  const res = config.claude.useFallbacks
    ? await client.beta.messages.create({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" })
    : await client.messages.create(params);
  if (res.stop_reason === "refusal") return null;
  const raw = res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
