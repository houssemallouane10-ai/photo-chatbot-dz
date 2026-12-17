// Tahwil les vocaux (fovals) l'kteba — Whisper (Groq wela OpenAI)
import { config } from "./config.js";

const EXT = {
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/m4a": "m4a",
  "audio/aac": "m4a",
  "video/mp4": "mp4",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/ogg": "ogg",
  "audio/opus": "ogg",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/webm": "webm",
};

// Kelmat t3awen Whisper yfhem l'contexte (darja + français + vocabulaire ta3 tswira)
const PROMPT_HINT =
  "سلام خويا، شحال الprix تاع la séance photo؟ عندي mariage في الصيف، نحب shooting و album و vidéo. " +
  "واش كاين disponibilité؟ réservation، wilaya، fiançailles، henna، naissance، studio، extérieur.";

export const sttEnabled = () => config.stt.provider !== "none";

export async function transcribe(buffer, contentType) {
  const { provider } = config.stt;
  if (provider === "none") throw new Error("Transcription désactivée");

  const ext = EXT[contentType] ?? "m4a";
  const form = new FormData();
  form.append("file", new Blob([buffer], { type: contentType || "audio/mp4" }), `voice.${ext}`);
  form.append("prompt", PROMPT_HINT);
  const lang = (process.env.STT_LANGUAGE ?? "ar").trim();
  if (lang) form.append("language", lang);

  let url, key, model;
  if (provider === "openai") {
    url = `${process.env.STT_BASE_URL || "https://api.openai.com/v1"}/audio/transcriptions`;
    key = config.stt.openaiKey;
    model = config.stt.openaiModel;
  } else {
    url = `${process.env.STT_BASE_URL || "https://api.groq.com/openai/v1"}/audio/transcriptions`;
    key = config.stt.groqKey;
    model = config.stt.groqModel;
  }
  form.append("model", model);
  form.append("response_format", "json");
  if (provider !== "openai" || model.startsWith("whisper")) form.append("temperature", "0");

  const res = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Transcription (${provider}) → ${res.status}: ${data?.error?.message ?? res.statusText}`);
  return (data.text ?? "").trim();
}
