// Serveur: yestqbel les webhooks ta3 Meta w y7ell l'admin
import express from "express";
import { config, checkConfig } from "./config.js";
import { cleanupMids } from "./db.js";
import { verifySignature } from "./meta.js";
import { handleWebhook } from "./webhook.js";
import { admin } from "./admin.js";

const missing = checkConfig();
if (missing.length) console.warn(`⚠️  Na9sin f .env: ${missing.join(", ")}`);

const app = express();
app.disable("x-powered-by");

app.get("/", (req, res) => res.send("📸 Chatbot rah yekhdem"));

// 1) Meta ttaakked mel webhook (marra wahda ki tconfiguri)
app.get("/webhook", (req, res) => {
  const ok = req.query["hub.mode"] === "subscribe" && req.query["hub.verify_token"] === config.meta.verifyToken;
  if (ok && config.meta.verifyToken) return res.status(200).send(req.query["hub.challenge"]);
  res.sendStatus(403);
});

// 2) Les messages yjiw hna
app.post("/webhook", express.raw({ type: "*/*", limit: "5mb" }), (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");
  if (!verifySignature(raw, req.get("x-hub-signature-256"))) {
    console.warn("[webhook] signature ghalta — requête marfoudha");
    return res.sendStatus(401);
  }
  res.sendStatus(200); // nrodou dghya l'Meta, w nkhadmou men ba3d
  try {
    handleWebhook(JSON.parse(raw.toString("utf8")));
  } catch (e) {
    console.error(`[webhook] ${e.message}`);
  }
});

app.use("/admin", admin);

setInterval(cleanupMids, 6 * 3600_000).unref();

app.listen(config.port, () => {
  console.log(`📸 Chatbot khddam 3la port ${config.port}`);
  console.log(`   Webhook: /webhook   Admin: /admin   Modèle: ${config.claude.model}`);
});
