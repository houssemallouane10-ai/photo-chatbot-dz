// Notifications l'photographe 3la Telegram (réservation jdida, client yheb yahder m3aha...)
import { config } from "./config.js";

export async function notifyOwner(text) {
  const { botToken, chatId } = config.telegram;
  console.log(`[notify] ${text.replace(/\n/g, " | ")}`);
  if (!botToken || !chatId) return;
  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 4000), disable_web_page_preview: true }),
    });
    if (!res.ok) console.error(`[notify] Telegram → ${res.status}`);
  } catch (e) {
    console.error(`[notify] Telegram: ${e.message}`);
  }
}
