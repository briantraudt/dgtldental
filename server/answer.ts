import { isAdviceRequest, isEmergency } from "./guard.js";
import { dayStatusLabel, weekFromHoursText, type HourDay } from "./practice-hours.js";
import { SERVICE_CATALOG } from "../src/lib/service-catalog.js";

export type QaPair = { question: string; answer: string };

export type Knowledge = {
  name: string;
  phone: string;
  address: string;
  hours: string;
  services: string[];
  insurance: string[];
  directions?: string | null;
  bookingNote?: string | null;
  about?: string | null;
  emergency?: string | null;
  qa?: QaPair[];
  profile?: {
    newPatients?: { accepting?: string; bring?: string; firstVisit?: string };
    ages?: { seeKids?: string; minAge?: string };
    insurance?: { stance?: string; medicaid?: string };
    payment?: { financing?: string; membership?: string };
    booking?: { method?: string; url?: string; cancelWindow?: string; cancelNote?: string };
    emergency?: { sameDay?: string; instructions?: string };
    providers?: { name?: string; credentials?: string };
    languages?: { spoken?: string };
    location?: { parking?: string; accessibility?: string };
    services?: { sedation?: string };
    serviceChoices?: Record<string, string>;
    holidays?: { label?: string; start?: string; end?: string; note?: string }[];
    contact?: { textPhone?: string; email?: string };
  } | null;
};

export type BotAnswer = {
  text: string;
  redactUser: boolean;
  showLead: boolean;
};

const SAFETY =
  "If you have trouble breathing or swallowing, swelling spreading toward your eye or neck, or bleeding that won't stop, call 911 or go to the nearest emergency room. This chat can't give dental advice.";

const DENTAL_EMERGENCY = /\b(dental emergency|knocked[- ]out|broken tooth|chipped tooth|cracked tooth|swollen face|lost crown|lost filling|\bemergency\b)/i;

const CALL = (phone: string) =>
  phone && !/pending/i.test(phone) ? phone : "the office";

function publicField(value: string | null | undefined): string {
  const v = (value || "").trim();
  if (!v || /^pending\b/i.test(v) || /pending\s*[—–-]\s*add your/i.test(v)) return "";
  return v;
}

function blank(value: string | null | undefined): boolean {
  return publicField(value).length === 0;
}

function list(items: string[] | null | undefined): string {
  const clean = (items || []).map((item) => item.trim()).filter(Boolean);
  if (clean.length === 0) return "";
  if (clean.length === 1) return clean[0];
  return `${clean.slice(0, -1).join(", ")} and ${clean[clean.length - 1]}`;
}

function includesTerm(haystack: string[], needle: string): string | undefined {
  const n = needle.toLowerCase().trim();
  if (!n) return undefined;
  return haystack.find((item) => {
    const h = item.toLowerCase();
    return h.includes(n) || n.includes(h);
  });
}

function matchedService(lower: string, services: string[]): string {
  const fromList = services.find((service) => lower.includes(service.toLowerCase()));
  if (fromList) return fromList;
  const known = [
    "cleaning",
    "filling",
    "crown",
    "implant",
    "invisalign",
    "braces",
    "whitening",
    "veneer",
    "denture",
    "extraction",
    "root canal",
  ];
  return known.find((item) => lower.includes(item)) || "";
}

export function answerFromKnowledge(raw: Knowledge, message: string): BotAnswer {
  const knowledge: Knowledge = {
    ...raw,
    name: publicField(raw.name),
    phone: publicField(raw.phone),
    address: publicField(raw.address),
    hours: publicField(raw.hours),
    directions: publicField(raw.directions),
    bookingNote: publicField(raw.bookingNote),
    about: publicField(raw.about),
    emergency: publicField(raw.emergency),
    services: (raw.services || []).map((item) => publicField(item)).filter(Boolean),
    insurance: (raw.insurance || []).map((item) => publicField(item)).filter(Boolean),
  };
  const text = message.trim();
  const phone = CALL(knowledge.phone);
  const office = knowledge.name || "the office";
  const missing = (subject: string) =>
    phone === "the office"
      ? `I don't have ${subject} on file. Leave your name and a phone or email and the office will call you back.`
      : `I don't have ${subject} on file. Please call ${phone}, or leave your name and a phone or email and the office will call you back.`;
  let needsCallback = false;
  const safe = (answer: BotAnswer): BotAnswer => {
    if (!/pending/i.test(answer.text)) return answer;
    return {
      ...answer,
      showLead: true,
      text:
        phone === "the office"
          ? "I don't have that on file yet. Leave your name and a phone or email and the office will call you back."
          : `I don't have that on file yet. Please call ${phone}, or leave your name and a phone or email and the office will call you back.`,
    };
  };

  if (isEmergency(text)) {
    return safe({
      redactUser: true,
      showLead: false,
      text: `If this is a medical emergency, call 911 now. For an urgent dental problem, call ${office}${phone === "the office" ? "" : ` at ${phone}`}. Please don't send health details in this chat.`,
    });
  }

  if (isAdviceRequest(text)) {
    return safe({
      redactUser: true,
      showLead: true,
      text: `I can't help with symptoms, diagnosis, or treatment. This isn't dental advice. Please call ${office}${phone === "the office" ? "" : ` at ${phone}`}, and don't share health details here. If it's an emergency, call 911.`,
    });
  }

  const qa = matchQa(knowledge.qa || [], text);
  if (qa) {
    return safe({
      text: `${qa} For anything about your own health, call ${phone}.`,
      redactUser: false,
      showLead: false,
    });
  }

  const lower = text.toLowerCase();
  const profile = raw.profile || {};
  const week = weekFromHoursText(knowledge.hours);
  const reply = (body: string, showLead = false, redactUser = false): BotAnswer =>
    safe({ text: body, redactUser, showLead });

  if (DENTAL_EMERGENCY.test(text)) {
    const policy = profile.emergency?.instructions || knowledge.emergency || `${office} can talk with you about an urgent dental problem.`;
    return reply(`${policy} Call ${phone}. ${SAFETY}`, true, true);
  }

  if (/\b(bring|what do i need)\b/i.test(text)) {
    const bring = profile.newPatients?.bring;
    return bring ? reply(`${office} asks you to bring ${bring}.`) : reply(missing("a what-to-bring list"), true);
  }

  if (/\b(cancel|reschedule|move my)\b/i.test(text)) {
    const note = [profile.booking?.cancelWindow, profile.booking?.cancelNote].filter(Boolean).join(". ");
    return note
      ? reply(`${office}'s cancellation notice is ${note}. Call ${phone} to change a visit.`)
      : reply(`Call ${office} at ${phone} to cancel or reschedule. I can't change a visit from this chat.`, true);
  }

  if (/\b(membership|savings plan)\b/i.test(text)) {
    return profile.payment?.membership
      ? reply(`${office}'s membership plan: ${profile.payment.membership}.`)
      : reply(missing("a membership plan"), true);
  }

  if (/\b(financing|carecredit|payment plan|monthly payments)\b/i.test(text)) {
    return profile.payment?.financing
      ? reply(`${office} lists this financing: ${profile.payment.financing}. Call ${phone} for details.`)
      : reply(missing("financing options"), true);
  }

  if (/\b(sedation|nitrous|laughing gas|nervous)\b/i.test(text)) {
    return profile.services?.sedation
      ? reply(`${office} offers ${profile.services.sedation}. Call ${phone} to ask about it. This isn't dental advice.`)
      : reply(missing("sedation options"), true);
  }

  if (/\b(kids|children|child|pediatric|how young)\b/i.test(text)) {
    if (profile.ages?.seeKids) {
      const age = profile.ages.minAge ? ` The youngest age listed is ${profile.ages.minAge}.` : "";
      return reply(`${office} ${profile.ages.seeKids === "No" ? "does not list children's visits" : "sees children"}.${age}`);
    }
    return reply(missing("whether this office sees children"), true);
  }

  if (/\b(new patient|accepting new)\b/i.test(text)) {
    return profile.newPatients?.accepting
      ? reply(`${office} says new patients: ${profile.newPatients.accepting}. ${profile.newPatients.firstVisit || ""}`.trim())
      : reply(missing("whether new patients are being accepted"), true);
  }

  if (/\b(bio|about the dentist|tell me about dr)\b/i.test(text) && profile.providers?.bio) {
    return reply(`${profile.providers.name || "The dentist"}: ${profile.providers.bio}`);
  }

  if (/\b(who is the dentist|which dentist|doctor|dr\.)\b/i.test(text)) {
    return profile.providers?.name
      ? reply(`The dentist on file is ${profile.providers.name}${profile.providers.credentials ? `, ${profile.providers.credentials}` : ""}.`)
      : reply(missing("the dentist's name"), true);
  }

  if (/\b(spanish|language|speak)\b/i.test(text)) {
    return profile.languages?.spoken
      ? reply(`${office} lists these languages: ${profile.languages.spoken}.`)
      : reply(missing("languages spoken"), true);
  }

  if (/\b(text|sms)\b/i.test(text)) {
    return profile.contact?.textPhone
      ? reply(`You can text ${office} at ${profile.contact.textPhone}.`)
      : reply(`I don't have a text number on file. Please call ${phone}.`, true);
  }

  if (/\b(email)\b/i.test(text)) {
    return profile.contact?.email
      ? reply(`The office email on file is ${profile.contact.email}.`)
      : reply(`I don't have a public email on file. Please call ${phone}.`, true);
  }

  if (/\b(parking)\b/i.test(text)) {
    return profile.location?.parking
      ? reply(`Parking: ${profile.location.parking}.`)
      : reply(missing("parking details"), true);
  }

  if (/\b(wheelchair|accessible|ada)\b/i.test(text)) {
    return profile.location?.accessibility
      ? reply(`Accessibility: ${profile.location.accessibility}.`)
      : reply(missing("accessibility details"), true);
  }

  if (/\b(saturday|sunday|weekend)\b/i.test(text)) {
    const saturday = dayAnswer(week, 5, "Saturday");
    const sunday = dayAnswer(week, 6, "Sunday");
    if (/\bsaturday\b/i.test(text) && saturday) return reply(saturday);
    if (/\bsunday\b/i.test(text) && sunday) return reply(sunday);
    if (saturday || sunday) return reply([saturday, sunday].filter(Boolean).join(" "));
  }

  if (/\b(open now|right now|still open)\b/i.test(text)) {
    const openNow = openNowAnswer(week, office);
    if (openNow) return reply(openNow);
  }

  if (/\bmedicaid\b/i.test(text)) {
    if (profile.insurance?.medicaid) {
      return reply(`Medicaid: ${profile.insurance.medicaid}. Coverage still depends on the exact plan, so call ${phone} to confirm.`);
    }
  }

  if (/\b(price|cost|how much|fee)\b/i.test(text)) {
    return reply(`I don't quote fees. Costs depend on the visit, so please call ${office} at ${phone}.`);
  }

  const holiday = holidayAnswer(text, profile.holidays || [], office, phone);
  if (holiday) return reply(holiday);

  const choice = serviceChoiceFrom(lower, profile.serviceChoices);
  if (choice) {
    if (choice.state === "offered") return reply(`Yes. ${office} offers ${choice.label}. Call ${phone} if you'd like to come in.`);
    if (choice.state === "referred") return reply(`${office} refers ${choice.label} to a specialist. Call ${phone} and the office can point you the right way.`);
    if (choice.state === "no") return reply(`${office} does not offer ${choice.label}. Call ${phone} if you need help finding care.`);
  }

  const parts: string[] = [];

  if (/\b(hours|open|closing|close|when are you|what time)\b/i.test(text) && !/\b(saturday|sunday|weekend|open now)\b/i.test(text)) {
    if (blank(knowledge.hours)) needsCallback = true;
    parts.push(blank(knowledge.hours) ? missing(`${office}'s hours`) : `${office} is open ${knowledge.hours}.`);
  }

  if (/\b(insurance|delta dental|cigna|aetna|metlife|medicaid|medicare|guardian|humana|ppo|hmo|plan)\b/i.test(text)) {
    const plans = knowledge.insurance || [];
    const named = plans.find((plan) => lower.includes(plan.toLowerCase()));
    if (named) {
      parts.push(`${office} has ${named} on the list of plans they accept. Call ${phone} to confirm your specific plan.`);
    } else if (plans.length > 0) {
      parts.push(
        `${office} lists these plans: ${list(plans)}. If you don't see yours, call ${phone} before you come in. Coverage depends on your plan.`,
      );
    } else {
      needsCallback = true;
      parts.push(missing(`an insurance list for ${office}`));
    }
  }

  if (/\b(service|cleaning|filling|crown|implant|invisalign|braces|whitening|veneer|denture|extraction|root canal|offer|do you do)\b/i.test(text)) {
    const services = knowledge.services || [];
    const named = includesTerm(services, matchedService(lower, services));
    if (named) {
      parts.push(`Yes. ${office} lists ${named}. Call ${phone} if you'd like to come in.`);
    } else if (services.length > 0) {
      parts.push(
        `I don't see that exact service on file. ${office} lists: ${list(services)}. Call ${phone} to confirm.`,
      );
    } else {
      needsCallback = true;
      parts.push(missing(`a service list for ${office}`));
    }
  }

  if (/\b(where|address|direction|located|parking|find you|map)\b/i.test(text)) {
    const bits = [
      blank(knowledge.address) ? "" : knowledge.address.trim().replace(/\.+$/, ""),
      knowledge.directions?.trim().replace(/\.+$/, "") || "",
    ].filter(Boolean);
    parts.push(
      bits.length
        ? `${office} is at ${bits.join(". ")}.`
        : (needsCallback = true, missing("directions")),
    );
  }

  if (/\b(phone|call you|number|reach you|contact)\b/i.test(text) && !/\bcontact me\b/i.test(text)) {
    parts.push(`You can call ${office} at ${phone}.`);
  }

  if (/\b(book|appointment|schedule|new patient|come in|visit|reservation)\b/i.test(text)) {
    const note = knowledge.bookingNote?.trim();
    parts.push(
      note
        ? `${note} You can also leave your name and a phone or email and ${office} will call you. I can't book a time from this chat.`
        : `I can't book a time from this chat. Call ${office} at ${phone}, or leave your name and a phone or email and the office will call you.`,
    );
  }

  if (/\b(price|cost|how much|fee|payment plan)\b/i.test(text)) {
    parts.push(
      `I don't quote fees. Costs depend on the visit, so please call ${office} at ${phone}.`,
    );
  }

  if (parts.length > 0) {
    return safe({
      text: unique(parts).join(" "),
      redactUser: false,
      showLead: needsCallback || /\b(book|appointment|schedule|new patient)\b/i.test(text),
    });
  }

  if (/\b(hello|hi|hey|good morning|good afternoon)\b/i.test(text) && text.length < 40) {
    return safe({
      text: `Hi, I'm the front desk assistant for ${office}. I can help with hours, services, insurance, directions, and how to reach the office.`,
      redactUser: false,
      showLead: false,
    });
  }

  return safe({
    text: `I don't have that in the information ${office} gave me. Please call ${phone}. I can take your name and a phone or email so the office can call you back.`,
    redactUser: false,
    showLead: true,
  });
}

function serviceChoiceFrom(lower: string, choices: Record<string, string> | undefined): { label: string; state: string } | null {
  if (!choices) return null;
  for (const item of SERVICE_CATALOG) {
    if (item.test.test(lower) && choices[item.key]) return { label: item.label, state: choices[item.key] };
  }
  return null;
}

function holidayAnswer(text: string, holidays: { label?: string; start?: string; end?: string; note?: string }[], office: string, phone: string): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(new Date());
  for (const holiday of holidays) {
    if (!holiday.start) continue;
    const end = holiday.end || holiday.start;
    const named = holiday.label && text.toLowerCase().includes(holiday.label.toLowerCase());
    const during = today >= holiday.start && today <= end;
    if (named || (during && /\b(open|hours|today|holiday)\b/i.test(text))) {
      return `${office} is closed for ${holiday.label || "a holiday"} from ${holiday.start} to ${end}. ${holiday.note || `Call ${phone} if you need help.`}`;
    }
  }
  return "";
}

function dayAnswer(week: HourDay[], index: number, label: string): string {
  const status = dayStatusLabel(week, index);
  if (!status) return "";
  if (status === "Closed") return `${label} is closed.`;
  if (status === "By appointment") return `${label} is by appointment.`;
  return `${label} hours are ${status}.`;
}

function openNowAnswer(week: HourDay[], office: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const weekday = (parts.find((part) => part.type === "weekday")?.value || "").slice(0, 3);
  const index = { Sun: 6, Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5 }[weekday];
  if (index === undefined) return "";
  const row = week[index];
  if (!row || row.status === "unset") return "";
  const label = dayStatusLabel(week, index);
  if (row.status !== "open") return `${office} is ${label.toLowerCase()} right now.`;
  const nowMinutes = Number(parts.find((part) => part.type === "hour")?.value || 0) * 60 + Number(parts.find((part) => part.type === "minute")?.value || 0);
  const [openHour, openMinute] = row.open.split(":").map(Number);
  const [closeHour, closeMinute] = row.close.split(":").map(Number);
  if (nowMinutes >= openHour * 60 + openMinute && nowMinutes < closeHour * 60 + closeMinute) {
    return `Yes. ${office} is open until ${label.split("–")[1]?.trim() || label}.`;
  }
  return `${office} is closed right now. Today's hours are ${label}.`;
}

function unique(parts: string[]): string[] {
  const seen = new Set<string>();
  return parts.filter((part) => {
    if (seen.has(part)) return false;
    seen.add(part);
    return true;
  });
}

function matchQa(pairs: QaPair[], message: string): string | null {
  const words = new Set(
    message
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length > 3),
  );
  if (words.size === 0) return null;

  let best: { score: number; answer: string } | null = null;
  for (const pair of pairs) {
    const qWords = pair.question
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length > 3);
    if (qWords.length === 0) continue;
    const overlap = qWords.filter((word) => words.has(word)).length;
    const score = overlap / qWords.length;
    if (overlap >= 2 && score >= 0.5 && (!best || score > best.score)) {
      best = { score, answer: pair.answer.trim() };
    }
  }
  return best?.answer || null;
}
