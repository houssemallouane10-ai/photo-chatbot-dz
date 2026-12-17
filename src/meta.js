// Kol wach yahder m3a Facebook / Instagram (Graph API)
import crypto from "node:crypto";
import { config } from "./config.js";
import { markMid } from "./db.js";

const GRAPH = () => `${process.env.META_GRAPH_BASE || "https://graph.facebook.com"}/${config.meta.graphVersion}`;

// Ntaakdou beli l'requête jat men 3and Meta bessah
export function verifySignature(rawBody, header) {
  if (!config.meta.appSecret) return false;
  if (!header || !header.startsWith("sha256=")) return false;
  const expected = crypto.createHmac("sha256", config.meta.appSecret).update(rawBody).digest("hex");
  const got = header.slice(7);
  if (got.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got, "hex"), Buffer.from(expected, "hex"));
}

async function graph(method, pathname, body) {
  const res = await fetch(`${GRAPH()}/${pathname}`, {
    method,
    headers: {
      Authorization: `Bearer ${config.meta.pageAccessToken}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message ?? res.statusText;
    throw new Error(`Graph API ${method} ${pathname.split("?")[0]} → ${res.status}: ${msg}`);
  }
  return data;
}

// Messenger yqbel 2000 harf, Instagram 1000: nqasmou l'message ila kan twil
export function splitMessage(text, max) {
  const parts = [];
  let rest = text.trim();
  while (rest.length > max) {
    let cut = rest.lastIndexOf("\n", max);
    if (cut < max * 0.5) cut = rest.lastIndexOf(" ", max);
    if (cut < max * 0.5) cut = max;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

export async function sendText(platform, psid, text) {
  const max = platform === "instagram" ? 1000 : 2000;
  const ids = [];
  for (const part of splitMessage(text, max)) {
    const data = await graph("POST", `${config.meta.pageId}/messages`, {
      recipient: { id: psid },
      messaging_type: "RESPONSE",
      message: { text: part },
    });
    if (data.message_id) {
      markMid(data.message_id, "out"); // bach n3arfou l'echo ta3na ma nkhaltouhch m3a l'photographe
      ids.push(data.message_id);
    }
  }
  return ids;
}

export async function senderAction(psid, action) {
  try {
    await graph("POST", `${config.meta.pageId}/messages`, { recipient: { id: psid }, sender_action: action });
  } catch {
    // Machi mouhim ila ma khdemch (ex: Instagram ma ysuportich kol les actions)
  }
}

export async function downloadAttachment(url, maxBytes = 25 * 1024 * 1024) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Téléchargement fichier → ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) throw new Error(`Fichier kbir bezzaf (${buf.length} bytes)`);
  return { buffer: buf, contentType: (res.headers.get("content-type") ?? "").split(";")[0].trim() };
}

export async function getProfileName(platform, psid) {
  try {
    if (platform === "instagram") {
      const d = await graph("GET", `${psid}?fields=name,username`);
      return d.name || d.username || null;
    }
    const d = await graph("GET", `${psid}?fields=first_name,last_name`);
    return [d.first_name, d.last_name].filter(Boolean).join(" ") || null;
  } catch {
    return null;
  }
}

// Rad 3lani tahet l'commentaire
export async function replyToComment(platform, commentId, text) {
  const edge = platform === "instagram" ? "replies" : "comments";
  return graph("POST", `${commentId}/${edge}`, { message: text });
}

// Message f l'privé l'wahed 3allaq (private reply)
export async function privateReply(commentId, text) {
  return graph("POST", `${config.meta.pageId}/messages`, {
    recipient: { comment_id: commentId },
    message: { text: text.slice(0, 1000) },
  });
}
