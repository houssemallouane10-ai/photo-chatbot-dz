// Jarrbi l'bot f l'terminal bla Facebook: npm run chat
//   ktbi message 3adi
//   /voice chemin/foval.m4a   → ytesti l'transcription
//   /img chemin/tswira.jpg    → yb3ath tswira
//   /reset                    → conversation jdida
import fs from "node:fs";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { addMessage, db, getHistory } from "../src/db.js";
import { config } from "../src/config.js";
import { generateReply } from "../src/brain.js";
import { transcribe } from "../src/transcribe.js";

let userKey = `test:${Date.now()}`;
const rl = readline.createInterface({ input, output });
console.log("📸 Test du chatbot — ktbi message (Ctrl+C bach tkhorji)\n");

const MIME = { m4a: "audio/mp4", mp4: "audio/mp4", mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", webm: "audio/webm", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
const mime = (f) => MIME[f.split(".").pop().toLowerCase()] ?? "application/octet-stream";

while (true) {
  const line = (await rl.question("👤 Nti: ")).trim();
  if (!line) continue;
  if (line === "/reset") {
    userKey = `test:${Date.now()}`;
    console.log("🔄 Conversation jdida\n");
    continue;
  }

  let content, log, hasVoice = false;
  try {
    if (line.startsWith("/voice ")) {
      const f = line.slice(7).trim();
      const text = await transcribe(fs.readFileSync(f), mime(f));
      console.log(`   (transcription: ${text})`);
      content = [{ type: "text", text: `🎤 ${text}` }];
      log = `🎤 ${text}`;
      hasVoice = true;
    } else if (line.startsWith("/img ")) {
      const f = line.slice(5).trim();
      content = [
        { type: "image", source: { type: "base64", media_type: mime(f), data: fs.readFileSync(f).toString("base64") } },
        { type: "text", text: "[📷 l'client b3ath had t-tswira]" },
      ];
      log = "[📷 b3ath tswira]";
    } else {
      content = [{ type: "text", text: line }];
      log = line;
    }

    const historyRows = getHistory(userKey, config.bot.historyLimit);
    db.prepare("INSERT OR IGNORE INTO users (user_key, platform, psid, created_at, last_seen) VALUES (?, 'facebook', ?, ?, ?)").run(userKey, userKey, Date.now(), Date.now());
    addMessage(userKey, "user", "client", log);
    const t0 = Date.now();
    const reply = await generateReply({ userKey, platform: "facebook", name: null, content, hasVoice, historyRows });
    addMessage(userKey, "assistant", "bot", reply.text);
    for (const b of reply.text.split(/^\s*---\s*$/m).map((s) => s.trim()).filter(Boolean)) console.log(`🤖 Bot: ${b}\n`);
    console.log(`   (${((Date.now() - t0) / 1000).toFixed(1)}s${reply.transferred ? " · transféré l'photographe" : ""})\n`);
  } catch (e) {
    console.error(`❌ ${e.message}\n`);
  }
}
