// Kol les réglages yjiw mel fichier .env (ou les variables ta3 l'hébergement)
import fs from "node:fs";
import path from "node:path";

if (fs.existsSync(".env")) process.loadEnvFile(".env");

const env = (name, fallback = "") => (process.env[name] ?? fallback).trim();
const num = (name, fallback) => {
  const v = Number(env(name, String(fallback)));
  return Number.isFinite(v) ? v : fallback;
};
const bool = (name, fallback) => {
  const v = env(name, String(fallback)).toLowerCase();
  return v === "1" || v === "true" || v === "yes";
};

export const config = {
  port: num("PORT", 3000),

  // Meta (Facebook + Instagram)
  meta: {
    verifyToken: env("META_VERIFY_TOKEN"),
    appSecret: env("META_APP_SECRET"),
    pageAccessToken: env("META_PAGE_ACCESS_TOKEN"),
    pageId: env("META_PAGE_ID"),
    igAccountId: env("META_IG_ACCOUNT_ID"),
    graphVersion: env("META_GRAPH_VERSION", "v23.0"),
  },

  // Claude
  claude: {
    model: env("CLAUDE_MODEL", "claude-opus-5-5"),
    effort: env("CLAUDE_EFFORT", "low"),
    // Ila Claude rfed yjaweb (safety), l'API t3awed b model akhor wahdha
    useFallbacks: bool("CLAUDE_FALLBACKS", true),
  },

  // Transcription ta3 les vocaux (fovals)
  stt: {
    provider: env("STT_PROVIDER", "groq"), // groq | openai | none
    groqKey: env("GROQ_API_KEY"),
    groqModel: env("GROQ_STT_MODEL", "whisper-large-v3"),
    openaiKey: env("OPENAI_API_KEY"),
    openaiModel: env("OPENAI_STT_MODEL", "gpt-4o-transcribe"),
  },

  // Telegram bach l'photographe tji-lha notification (booking, transfert...)
  telegram: {
    botToken: env("TELEGRAM_BOT_TOKEN"),
    chatId: env("TELEGRAM_CHAT_ID"),
  },

  admin: {
    password: env("ADMIN_PASSWORD"),
  },

  bot: {
    debounceMs: num("DEBOUNCE_MS", 3500), // nestnaw l'client ykammel ykteb
    historyLimit: num("HISTORY_LIMIT", 30),
    humanPauseHours: num("HUMAN_PAUSE_HOURS", 12), // ki l'photographe trod b yedha
    maxBookingsPerDay: num("MAX_BOOKINGS_PER_DAY", 2),
    timezone: env("TIMEZONE", "Africa/Algiers"),
    commentReplies: bool("ENABLE_COMMENT_REPLIES", true),
    enabled: bool("BOT_ENABLED", true),
  },

  paths: {
    db: env("DB_PATH", path.resolve("data/bot.db")),
    knowledge: env("KNOWLEDGE_PATH", path.resolve("config/business.md")),
  },
};

export function checkConfig({ needMeta = true } = {}) {
  const missing = [];
  if (needMeta) {
    for (const k of ["verifyToken", "appSecret", "pageAccessToken", "pageId"]) {
      if (!config.meta[k]) missing.push(`META_${k.replace(/[A-Z]/g, (c) => "_" + c).toUpperCase()}`);
    }
  }
  if (config.stt.provider === "groq" && !config.stt.groqKey) missing.push("GROQ_API_KEY (wela STT_PROVIDER=none)");
  if (config.stt.provider === "openai" && !config.stt.openaiKey) missing.push("OPENAI_API_KEY");
  return missing;
}
