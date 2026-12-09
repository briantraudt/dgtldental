import { isAdviceRequest, isEmergency } from "./guard.js";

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
};

export type BotAnswer = {
  text: string;
  redactUser: boolean;
  showLead: boolean;
};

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
  const parts: string[] = [];

  if (/\b(hours|open|closing|close|when are you|what time)\b/i.test(text)) {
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
