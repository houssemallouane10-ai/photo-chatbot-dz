# 📸 شات بوت لصفحة مصوّرة — Facebook + Instagram بالدارجة

بوت يردّ على الزبائن في **Messenger** و **Instagram** بالدارجة الجزائرية، 24/24:

- 💬 يهدر بالدارجة (بالعربية، ولا بالـarabizi كيما `wesh chhal`، ولا بالفرنسية — يتبّع الزبون)
- 🎤 **يفهم الفوكالات** و يردّ عليهم عادي
- 📷 يشوف التصاور اللي يبعثوهم (inspiration، robe، salle…) و يعلّق عليهم
- 💰 يعطي الprix و الpacks من الفيشي تاعك برك (ما يخترعش)
- 📅 يشوف إذا الdate فارغة، و يسجّل الحجز (الاسم + التيليفون + التاريخ + البلاصة)
- 🔔 يبعثلك notification على Telegram كي يكون حجز جديد ولا زبون يحب يهدر معاك
- 🙋 إذا رديتي انتي بيدك من الصفحة، البوت **يسكت وحدو** مع هاداك الزبون (12 ساعة)
- 💌 يردّ على الكومنتارات ("prix?"، "chhal?") في الpublic و يبعث الprix في الخاص
- 🧠 يستنى الزبون يكمّل يكتب (كي يبعث 3-4 ميساجات ورا بعض) و يردّ مرة وحدة
- 🖥️ لوحة تحكم `/admin`: الحجوزات، المحادثات، الأيام المسكّرة، تسكيت/تشعيل البوت

---

## 1) بدّلي المعلومات تاعك

افتحي **`config/business.md`** و بدّلي كلش: الاسم، البلاصة، الpacks، الprix، العربون، أجل التسليم، الأسئلة المتكررة…
هادا هو "المخ" تاع البوت. كل ما تكتبي فيه معلومات مليحة، كل ما يجاوب خير.
البوت يقراه في كل ميساج، ما يلزمش تعاودي تشعلي السيرفر.

> إذا حبيتي تبدّلي **طريقة الهدرة** تاع البوت (أكثر رسمي، أقل إيموجي…) راهي في `src/prompt.js`.

## 2) المفاتيح اللي لازمين

| واش | منين | علاش |
|---|---|---|
| `ANTHROPIC_API_KEY` | [platform.claude.com](https://platform.claude.com) → API Keys | العقل تاع البوت (Claude) |
| `GROQ_API_KEY` | [console.groq.com/keys](https://console.groq.com/keys) | تحويل الفوكالات لكتابة (Whisper) |
| `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` | @BotFather و @userinfobot | الnotifications (اختياري) |
| مفاتيح Meta | شوفي الخطوة 4 | باش يتربط بالصفحة |

انسخي `.env.example` لـ `.env` و عمّريه.

## 3) جرّبي البوت في الterminal (قبل Facebook)

```bash
npm install
```

```bash
cp .env.example .env
```

(حطي غير `ANTHROPIC_API_KEY` و `GROQ_API_KEY` للتجربة)

```bash
npm run chat
```

اكتبي كيما زبون: `salam chhal prix mariage?` ولا `السلام عليكم عندي عرس 15 أوت في وهران`.
باش تجربي فوكال: `/voice chemin/vers/foval.m4a` — تصويرة: `/img photo.jpg` — محادثة جديدة: `/reset`

## 4) الربط مع Facebook و Instagram

1. روحي لـ [developers.facebook.com](https://developers.facebook.com) → **Create App** → نوع **Business**.
2. زيدي الproduits: **Messenger** و **Instagram** (Instagram API with Facebook Login).
3. اربطي حساب Instagram **professionnel** بالصفحة تاع Facebook (من إعدادات الصفحة).
4. في Instagram (التطبيق): Paramètres → Confidentialité → Messages → **Autoriser l'accès aux messages** (Outils connectés) ✅
5. خودي **Page Access Token** (الأحسن token دايم من Business Manager → Utilisateurs système) و حطيه في `META_PAGE_ACCESS_TOKEN`.
   الpermissions اللازمين:
   `pages_messaging`, `pages_manage_metadata`, `pages_read_engagement`, `pages_show_list`,
   `instagram_basic`, `instagram_manage_messages`,
   و للكومنتارات: `pages_manage_engagement`, `pages_read_user_content`, `instagram_manage_comments`
6. **Webhooks**:
   - Callback URL: `https://النطاق-تاعك/webhook`
   - Verify token: نفس الكلمة اللي في `META_VERIFY_TOKEN`
   - Page: `messages`, `messaging_postbacks`, `message_echoes`, `feed`
   - Instagram: `messages`, `messaging_postbacks`, `comments`
   - و ما تنسايش **Subscribe** الصفحة للapp.
7. ⚠️ **مهم**: كي الapp في mode *Développement*، البوت يردّ غير على الناس اللي عندهم rôle في الapp.
   باش يردّ على كامل الناس لازم **App Review** (Advanced Access لـ `pages_messaging` و `instagram_manage_messages`) و تحطي الapp في mode **Live**.
   Meta تطلب vidéo صغيرة تبيّن البوت يخدم + politique de confidentialité.

## 5) الhébergement (السيرفر)

البوت لازم يكون في سيرفر خدام 24/24 بـ HTTPS. خيارات:

- **Railway** / **Render** / **Fly.io**: ارفعي المشروع، حطي المتغيرات تاع `.env` في الإعدادات، و الcommande `npm start`.
  ⚠️ لازم **disque persistant / volume** على `data/` (فيه الحجوزات و المحادثات)، ولا تضيع كل ما يعاود يتشعل.
- **VPS** (Hetzner، OVH…): `docker build -t photobot .` من بعد `docker run -d --env-file .env -v $(pwd)/data:/app/data -p 3000:3000 photobot` و حطي HTTPS (Caddy ولا Nginx).

Node.js **22.13 ولا أحدث** لازم.

## 6) لوحة التحكم

`https://النطاق-تاعك/admin` (اسم المستخدم: أي حاجة، كلمة السر: `ADMIN_PASSWORD`)

- تبدّلي حالة الحجز: `pending` → `confirmed` (الdate تتحسب معمّرة) ولا `cancelled`
- تسكّري أيام (عطلة، محجوزة من برا…)
- تشوفي كل محادثة، تسكّتي البوت مع زبون، و تردّي من تما
- زر **حبّس البوت** يسكّت البوت مع الكل

## كيفاش يخدم (للتقنيين)

```
Meta webhook ─► /webhook (vérif signature) ─► queue par client (debounce 3.5s)
   ├─ foval  ─► téléchargement ─► Whisper (Groq/OpenAI) ─► "🎤 texte"
   ├─ image  ─► base64 ─► Claude vision
   └─ texte
        ─► Claude (claude-opus-5-5, effort low, prompt caching, fallback automatique)
             outils: check_availability · save_booking_request · transfer_to_human
        ─► réponse découpée en bulles ("---") ─► Graph API send
Echo (réponse humaine depuis l'inbox) ─► pause du bot pour ce client
Commentaires ─► Claude (JSON) ─► réponse publique + private reply
```

| Fichier | Rôle |
|---|---|
| `config/business.md` | Les infos du business (prix, packs…) |
| `src/prompt.js` | Personnalité / règles du bot (darja) |
| `src/brain.js` | Appels Claude + boucle d'outils + commentaires |
| `src/tools.js` | Disponibilité, réservation, transfert humain |
| `src/webhook.js` | Messages, fovals, images, echos, commentaires |
| `src/transcribe.js` | Transcription audio |
| `src/admin.js` | Tableau de bord |
| `test/e2e.test.js` | Test complet avec des mocks (`npm test`) |

**Le coût**: Claude Opus 5.5 (4$ / 20$ par million de tokens), avec cache du prompt. Pour réduire, `CLAUDE_MODEL=claude-sonnet-5-5` (moins cher, un peu moins fort) — c'est votre choix.
**Fallback**: si Claude refuse une réponse (filtre de sécurité), l'API relance automatiquement sur un autre modèle (`CLAUDE_FALLBACKS=true`). Mettez `false` pour désactiver.
