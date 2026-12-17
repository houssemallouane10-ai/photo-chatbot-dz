// Les outils li Claude ynajem yesta3melhom: ychouf la date, ysajjel réservation, ydawwer l'photographe
import { config } from "./config.js";
import { addBooking, dayStatus, getUser, pauseUser } from "./db.js";
import { notifyOwner } from "./notify.js";

export const TOOLS = [
  {
    name: "check_availability",
    description:
      "Ychouf ila la date (nhar) fargha 3and l'photographe. Esta3mlou dima 9bel ma tqoul l'client beli la date disponible. " +
      "Date b format YYYY-MM-DD. Ila l'client qal 'jeudi jay' wela '15 août', hasseb-ha b la date ta3 lyoum li kayna f contexte.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { date: { type: "string", description: "YYYY-MM-DD" } },
      required: ["date"],
      additionalProperties: false,
    },
  },
  {
    name: "save_booking_request",
    description:
      "Ysajjel demande de réservation w yb3ath notification l'photographe bach t3ayet l'client w tconfirmi. " +
      "Esta3mlou ghir ki ykoun 3andek: l'ism, numéro téléphone, no3 l'prestation, la date, w l'blasa (wilaya/salle). " +
      "Ma tsajjelch marrtin nafs l'demande.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        full_name: { type: "string" },
        phone: { type: "string", description: "Numéro jazayri, ex 0555123456" },
        service: { type: "string", description: "Ex: Mariage photo+vidéo, Fiançailles, Shooting studio..." },
        event_date: { type: "string", description: "YYYY-MM-DD" },
        location: { type: "string", description: "Wilaya / commune / salle des fêtes" },
        details: { type: "string", description: "Formule, budget, remarques... (wela chaîne vide)" },
      },
      required: ["full_name", "phone", "service", "event_date", "location", "details"],
      additionalProperties: false,
    },
  },
  {
    name: "transfer_to_human",
    description:
      "Ydawwer l'conversation l'photographe b yedha w l'bot yseket m3a had l'client. Esta3mlou ki: l'client tlab yahder m3a l'photographe, " +
      "réclamation wela client za3fan, négociation ta3 prix kharej les règles, question ma tal9ach jawabha f les infos, wela haja hassasa.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        reason: { type: "string" },
        summary: { type: "string", description: "Résumé qsir ta3 wach yheb l'client" },
      },
      required: ["reason", "summary"],
      additionalProperties: false,
    },
  },
];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function todayIn(tz) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(),
  );
}

function validDate(date) {
  if (!DATE_RE.test(date)) return "Format ghalet, lazem YYYY-MM-DD";
  const d = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date) return "Date ma kaynach";
  if (date < todayIn(config.bot.timezone)) return "Had la date fatet";
  return null;
}

// Numéro jazayri: 05/06/07 + 8 ar9am, wela fixe 0X + 7 ar9am, wela b +213
export function normalizePhone(raw) {
  let p = String(raw).replace(/[\s.\-()]/g, "");
  p = p.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)); // ar9am 3arbiya
  if (p.startsWith("+213")) p = "0" + p.slice(4);
  else if (p.startsWith("00213")) p = "0" + p.slice(5);
  else if (p.startsWith("213") && p.length === 12) p = "0" + p.slice(3);
  if (/^0[567]\d{8}$/.test(p) || /^0[2-4]\d{7}$/.test(p)) return p;
  return null;
}

export async function runTool(name, input, ctx) {
  switch (name) {
    case "check_availability": {
      const err = validDate(input.date);
      if (err) return { error: err };
      const s = dayStatus(input.date);
      const full = s.blocked || s.confirmed >= config.bot.maxBookingsPerDay;
      return {
        date: input.date,
        available: !full,
        note: full
          ? "Had nhar m3ammer. Proposer date 9riba wela qoul l'client yetsenna confirmation men l'photographe."
          : s.pending > 0
            ? "Fargha, bessah kayen demandes khrin en attente: qoul l'client beli la date ma tetbloquach hta ydfa3 l'3arboun."
            : "Fargha.",
      };
    }

    case "save_booking_request": {
      const err = validDate(input.event_date);
      if (err) return { error: `event_date: ${err}` };
      const phone = normalizePhone(input.phone);
      if (!phone) return { error: "Numéro ghalet. Tlob men l'client numéro jazayri sahih (ex: 0555 12 34 56)." };
      const id = addBooking({ ...input, phone, user_key: ctx.userKey });
      const user = getUser(ctx.userKey);
      await notifyOwner(
        `📸 Réservation jdida #${id} (${ctx.platform})\n` +
          `👤 ${input.full_name}${user?.name ? ` (${user.name})` : ""}\n📞 ${phone}\n🎯 ${input.service}\n` +
          `📅 ${input.event_date}\n📍 ${input.location}\n📝 ${input.details || "-"}`,
      );
      return {
        ok: true,
        booking_id: id,
        note: "Tsajlet. Qoul l'client beli l'photographe ghadi t3aytlou bach tconfirmi, w fakkrou b l'3arboun ila kan.",
      };
    }

    case "transfer_to_human": {
      pauseUser(ctx.userKey, config.bot.humanPauseHours);
      const user = getUser(ctx.userKey);
      await notifyOwner(
        `🙋 Client yheb yahder m3ak (${ctx.platform})\n👤 ${user?.name ?? ctx.userKey}\n` +
          `❓ ${input.reason}\n📝 ${input.summary}\n(L'bot sket m3ah ${config.bot.humanPauseHours} sa3a)`,
      );
      return {
        ok: true,
        note: "L'photographe tlat3et. Qoul l'client b lotf beli ghadi trod 3lih hiya b nafsha f a9rab wa9t. Ma tzidch t9oul walou men ba3d.",
      };
    }

    default:
      return { error: `Outil ma kaynch: ${name}` };
  }
}
