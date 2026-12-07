import { readFileSync } from "node:fs";
import { lookup } from "node:dns/promises";
import net from "node:net";

export type PracticeDraft = {
  name: string;
  phone: string;
  address: string;
  hours: string;
  services: string[];
  insurance: string[];
  directions: string;
  bookingNote: string;
  about: string;
  sourceUrl: string;
  pagesFetched: string[];
};

const SERVICES = [
  "Dental cleanings",
  "Exams",
  "Fillings",
  "Crowns",
  "Bridges",
  "Dental implants",
  "Root canals",
  "Extractions",
  "Wisdom teeth",
  "Dentures",
  "Invisalign",
  "Braces",
  "Teeth whitening",
  "Veneers",
  "Bonding",
  "Sealants",
  "Night guards",
  "Deep cleaning",
  "Emergency visits",
  "Pediatric dentistry",
  "Oral surgery",
  "Periodontal treatment",
];

const SERVICE_PATTERNS: { label: string; test: RegExp }[] = [
  { label: "Dental cleanings", test: /\bcleanings?\b|\bprophylaxis\b|\bhygiene\b/i },
  { label: "Exams", test: /\b(dental )?exams?\b|\bcheck-?ups?\b/i },
  { label: "Fillings", test: /\bfillings?\b|\bcomposite\b/i },
  { label: "Crowns", test: /\bcrowns?\b/i },
  { label: "Bridges", test: /\bbridges?\b/i },
  { label: "Dental implants", test: /\bimplants?\b/i },
  { label: "Root canals", test: /\broot canals?\b|\bendodont/i },
  { label: "Extractions", test: /\bextractions?\b/i },
  { label: "Wisdom teeth", test: /\bwisdom teeth\b/i },
  { label: "Dentures", test: /\bdentures?\b|\bpartials?\b/i },
  { label: "Invisalign", test: /\binvisalign\b/i },
  { label: "Braces", test: /\bbraces\b|\borthodont/i },
  { label: "Teeth whitening", test: /\bwhiten(?:ing)?\b|\bbleaching\b/i },
  { label: "Veneers", test: /\bveneers?\b/i },
  { label: "Bonding", test: /\bbonding\b/i },
  { label: "Sealants", test: /\bsealants?\b/i },
  { label: "Night guards", test: /\bnight guards?\b|\bmouth\s?guards?\b/i },
  { label: "Deep cleaning", test: /\bdeep cleaning\b|\bscaling and root\b/i },
  { label: "Emergency visits", test: /\bemergency (?:visits?|dentistry|care)\b/i },
  { label: "Pediatric dentistry", test: /\bpediatric\b|\bchildren'?s dentistry\b/i },
  { label: "Oral surgery", test: /\boral surgery\b/i },
  { label: "Periodontal treatment", test: /\bperiodont/i },
];

const INSURERS = [
  "Delta Dental",
  "Cigna",
  "Aetna",
  "MetLife",
  "Guardian",
  "Humana",
  "UnitedHealthcare",
  "United Concordia",
  "Blue Cross Blue Shield",
  "Medicaid",
  "Medicare",
  "Principal",
  "GEHA",
  "Ameritas",
  "Lincoln Financial",
  "Renaissance",
  "DenteMax",
  "Careington",
  "Spirit",
  "Aflac",
  "Tricare",
  "CHIP",
];

const EMPTY: Omit<PracticeDraft, "sourceUrl" | "pagesFetched"> = {
  name: "",
  phone: "",
  address: "",
  hours: "",
  services: [],
  insurance: [],
  directions: "",
  bookingNote: "",
  about: "",
};

export function extractPractice(html: string, pageUrl: string): PracticeDraft {
  const draft: PracticeDraft = {
    ...EMPTY,
    services: [],
    insurance: [],
    sourceUrl: pageUrl,
    pagesFetched: [pageUrl],
  };

  const jsonLd = readJsonLd(html);
  if (jsonLd.name) draft.name = jsonLd.name;
  if (jsonLd.phone) draft.phone = jsonLd.phone;
  if (jsonLd.address) draft.address = jsonLd.address;
  if (jsonLd.hours) draft.hours = jsonLd.hours;

  const text = htmlToText(html);
  if (!draft.name) draft.name = readTitle(html);

  if (!draft.phone) draft.phone = findPhone(text);
  if (!draft.address) draft.address = findAddress(text);
  const textHours = findHours(text);
  if (textHours && /\b(a\.?m\.?|p\.?m\.?)\b/i.test(textHours)) draft.hours = textHours;
  else if (!draft.hours) draft.hours = textHours;

  draft.services = findServices(text);
  draft.insurance = findInsurance(text);
  draft.directions = findSnippet(text, /\b(directions|parking|located|suite|floor)\b/i);
  draft.bookingNote = findSnippet(text, /\b(new patients?|appointments?|book online|request an appointment|call to schedule)\b/i);
  draft.about = findAbout(text);

  return trimDraft(draft);
}

export function mergeDrafts(pages: PracticeDraft[]): PracticeDraft {
  const [first, ...rest] = pages;
  const merged: PracticeDraft = {
    ...first,
    services: [...first.services],
    insurance: [...first.insurance],
    pagesFetched: pages.flatMap((page) => page.pagesFetched),
  };
  for (const page of rest) {
    for (const key of ["name", "phone", "address", "hours", "directions", "bookingNote", "about"] as const) {
      if (!merged[key] && page[key]) merged[key] = page[key];
    }
    merged.services = unique([...merged.services, ...page.services]);
    merged.insurance = unique([...merged.insurance, ...page.insurance]);
  }
  return merged;
}

export async function scrapePractice(rawUrl: string): Promise<PracticeDraft> {
  const bundled = bundledSample(rawUrl);
  if (bundled) return bundled;

  const firstUrl = validatePublicHttpUrl(rawUrl);
  const firstHtml = await fetchHtml(firstUrl);
  const first = extractPractice(firstHtml, firstUrl.toString());

  const extras: PracticeDraft[] = [first];
  if (!first.hours || !first.phone || first.services.length === 0) {
    const paths = ["/contact", "/contact-us", "/about", "/services"];
    for (const path of paths) {
      if (extras.length >= 3) break;
      const next = new URL(path, firstUrl);
      if (next.host !== firstUrl.host) continue;
      try {
        const html = await fetchHtml(next);
        extras.push(extractPractice(html, next.toString()));
      } catch {
        // A missing contact page is normal.
      }
    }
  }
  return mergeDrafts(extras);
}

function bundledSample(rawUrl: string): PracticeDraft | null {
  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.pathname !== "/sample-practice.html") return null;
  const host = url.hostname.toLowerCase();
  const ownHost =
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "dgtldental.com" ||
    host.endsWith(".dgtldental.com") ||
    host.endsWith(".vercel.app");
  if (!ownHost) return null;
  const html = readFileSync(new URL("../public/sample-practice.html", import.meta.url), "utf8");
  return extractPractice(html, url.toString());
}

export function validatePublicHttpUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error("Enter a full website address, including https://");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only http and https websites can be read.");
  }
  if (url.username || url.password) {
    throw new Error("That address is not allowed.");
  }
  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new Error("Only standard website ports are allowed.");
  }
  const host = url.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host === "metadata.google.internal" ||
    host === "metadata.internal"
  ) {
    throw new Error("That address is not allowed.");
  }
  if (net.isIP(host) && !ipIsPublic(host)) {
    throw new Error("That address is not allowed.");
  }
  return url;
}

async function fetchHtml(url: URL, redirects = 0): Promise<string> {
  if (redirects > 3) throw new Error("Too many redirects.");
  await assertPublicHost(url.hostname);

  const response = await fetch(url, {
    method: "GET",
    redirect: "manual",
    headers: {
      "user-agent": "DGTLDentalBot/1.0 (+https://dgtldental.com)",
      accept: "text/html,application/xhtml+xml",
    },
    signal: AbortSignal.timeout(8000),
  });

  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get("location");
    if (!location) throw new Error("The website redirected without a destination.");
    const next = validatePublicHttpUrl(new URL(location, url).toString());
    return fetchHtml(next, redirects + 1);
  }

  if (!response.ok) {
    throw new Error(`The website returned ${response.status}.`);
  }

  const type = response.headers.get("content-type") || "";
  if (!/text\/html|application\/xhtml\+xml|text\/plain/i.test(type) && type !== "") {
    throw new Error("That page is not a website page we can read.");
  }

  const reader = response.body?.getReader();
  if (!reader) throw new Error("The website returned an empty page.");
  const chunks: Uint8Array[] = [];
  let received = 0;
  const limit = 400_000;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > limit) {
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

async function assertPublicHost(hostname: string): Promise<void> {
  if (net.isIP(hostname)) {
    if (!ipIsPublic(hostname)) throw new Error("That address is not allowed.");
    return;
  }
  const records = await lookup(hostname, { all: true, verbatim: true });
  if (records.length === 0 || records.some((record) => !ipIsPublic(record.address))) {
    throw new Error("That address is not allowed.");
  }
}

function ipIsPublic(ip: string): boolean {
  const normalized = ip.toLowerCase().startsWith("::ffff:") ? ip.slice(7) : ip;
  const kind = net.isIP(normalized);
  if (kind === 4) {
    const parts = normalized.split(".").map((part) => Number(part));
    const [a, b] = parts;
    if (parts.some((part) => Number.isNaN(part))) return false;
    if (a === 10 || a === 127 || a === 0) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a >= 224) return false;
    return true;
  }
  if (kind === 6) {
    const lower = normalized.toLowerCase();
    if (lower === "::1" || lower === "::") return false;
    if (lower.startsWith("fc") || lower.startsWith("fd")) return false;
    if (lower.startsWith("fe80")) return false;
    if (lower.startsWith("ff")) return false;
    return true;
  }
  return false;
}

function readJsonLd(html: string): Partial<PracticeDraft> {
  const blocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const found: Partial<PracticeDraft> = {};
  for (const block of blocks) {
    try {
      const parsed = JSON.parse(block[1]);
      const nodes = Array.isArray(parsed) ? parsed : parsed["@graph"] ? parsed["@graph"] : [parsed];
      for (const node of nodes) {
        if (!node || typeof node !== "object") continue;
        const type = JSON.stringify(node["@type"] || "").toLowerCase();
        if (!/dentist|localbusiness|medicalbusiness|medicalclinic|organization|place/.test(type) && !node.telephone && !node.address) {
          continue;
        }
        if (!found.name && typeof node.name === "string") found.name = clean(node.name);
        if (!found.phone && typeof node.telephone === "string") found.phone = findPhone(node.telephone) || clean(node.telephone);
        if (!found.address && node.address) found.address = formatAddress(node.address);
        if (!found.hours) found.hours = formatHours(node);
      }
    } catch {
      // Ignore broken JSON-LD.
    }
  }
  return found;
}

function formatAddress(address: unknown): string {
  if (typeof address === "string") return clean(address);
  if (!address || typeof address !== "object") return "";
  const record = address as Record<string, string>;
  return [record.streetAddress, record.addressLocality, record.addressRegion, record.postalCode]
    .map((part) => (part || "").trim())
    .filter(Boolean)
    .join(", ");
}

function formatHours(node: Record<string, unknown>): string {
  if (typeof node.openingHours === "string") return humanizeOpeningHours(node.openingHours);
  if (Array.isArray(node.openingHours)) {
    return node.openingHours.map((item) => humanizeOpeningHours(String(item))).filter(Boolean).join("; ");
  }
  if (Array.isArray(node.openingHoursSpecification)) {
    return node.openingHoursSpecification
      .map((spec) => {
        if (!spec || typeof spec !== "object") return "";
        const item = spec as Record<string, string>;
        const day = Array.isArray(item.dayOfWeek) ? item.dayOfWeek.join(", ") : String(item.dayOfWeek || "");
        const dayName = day.replace("https://schema.org/", "").replace("http://schema.org/", "");
        if (!item.opens || !item.closes) return dayName;
        return `${dayName} ${item.opens}–${item.closes}`;
      })
      .filter(Boolean)
      .join("; ");
  }
  return "";
}

function humanizeOpeningHours(value: string): string {
  return value
    .replace(/\bMo\b/g, "Monday")
    .replace(/\bTu\b/g, "Tuesday")
    .replace(/\bWe\b/g, "Wednesday")
    .replace(/\bTh\b/g, "Thursday")
    .replace(/\bFr\b/g, "Friday")
    .replace(/\bSa\b/g, "Saturday")
    .replace(/\bSu\b/g, "Sunday");
}

function htmlToText(html: string): string {
  return decode(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<(br|\/p|\/div|\/li|\/tr|\/h\d)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function readTitle(html: string): string {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "";
  return clean(decode(title)).split("|")[0].split("–")[0].split("-")[0].trim();
}

function findPhone(text: string): string {
  const matches = text.match(/(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/g) || [];
  const candidate = matches.find((item) => {
    const digits = item.replace(/\D/g, "");
    return digits.length >= 10 && !digits.endsWith("0911");
  });
  return candidate ? formatPhone(candidate) : "";
}

function formatPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  const ten = digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (ten.length !== 10) return value.trim();
  return `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}`;
}

function findAddress(text: string): string {
  const match = text.match(
    /\d{1,6}\s+[A-Za-z0-9.'\-\s]{2,40}\b(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Way|Parkway|Pkwy|Highway|Hwy)\b[^.\n]{0,60}?\b[A-Z]{2}\b\s+\d{5}(?:-\d{4})?/i,
  );
  return match ? clean(match[0]) : "";
}

function findHours(text: string): string {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const hourLines = lines.filter((line) =>
    /\b(mon|tue|wed|thu|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(line) &&
    /\b(\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)|closed|by appointment)\b/i.test(line),
  );
  if (hourLines.length >= 1) return hourLines.slice(0, 7).join("; ").slice(0, 400);

  const index = lines.findIndex((line) => /\boffice hours\b|\bhours of operation\b|\bhours\b/i.test(line));
  if (index >= 0) {
    return lines.slice(index, index + 6).join(" ").slice(0, 400);
  }
  return "";
}

function findServices(text: string): string[] {
  return unique(SERVICE_PATTERNS.filter((item) => item.test.test(text)).map((item) => item.label)).filter((label) =>
    SERVICES.includes(label),
  );
}

function findInsurance(text: string): string[] {
  return INSURERS.filter((name) => new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text));
}

function findSnippet(text: string, pattern: RegExp): string {
  const lines = text.split("\n").map((line) => line.trim()).filter((line) => line.length > 20);
  const line = lines.find((item) => pattern.test(item));
  return line ? line.slice(0, 280) : "";
}

function findAbout(text: string): string {
  const lines = text.split("\n").map((line) => line.trim()).filter((line) => line.length > 80 && line.length < 400);
  const about = lines.find((line) => /\b(we|our (?:office|practice|team)|family dental|welcome)\b/i.test(line));
  return about ? about.slice(0, 320) : "";
}

function trimDraft(draft: PracticeDraft): PracticeDraft {
  return {
    ...draft,
    name: draft.name.slice(0, 120),
    phone: draft.phone.slice(0, 40),
    address: draft.address.slice(0, 200),
    hours: draft.hours.slice(0, 400),
    directions: draft.directions.slice(0, 280),
    bookingNote: draft.bookingNote.slice(0, 280),
    about: draft.about.slice(0, 320),
  };
}

function unique(items: string[]): string[] {
  return [...new Set(items)];
}

function clean(value: string): string {
  return decode(value).replace(/\s+/g, " ").trim();
}

function decode(value: string): string {
  return value
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}
