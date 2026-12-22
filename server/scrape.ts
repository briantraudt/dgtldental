import { readFileSync } from "node:fs";
import { lookup } from "node:dns/promises";
import net from "node:net";
import { contactPageUrl, findPostalAddress, hasZip } from "./practice-address.js";
import { combineHours, hoursFromSchemaNode } from "./practice-hours.js";
import { choosePracticeName } from "./practice-name.js";
import { FIELD_LIMITS } from "./field-limits.js";
import { locationDirections } from "./practice-directions.js";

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
  email: string;
  textPhone: string;
  bookingUrl: string;
  sourceUrl: string;
  pagesFetched: string[];
  findings: Finding[];
};

export type Finding = {
  field: string;
  label: string;
  value: string;
  snippet: string;
  url: string;
  confidence: number;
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
  email: "",
  textPhone: "",
  bookingUrl: "",
  findings: [],
};

export function extractPractice(html: string, pageUrl: string): PracticeDraft {
  const draft: PracticeDraft = {
    ...EMPTY,
    services: [],
    insurance: [],
  sourceUrl: pageUrl,
  pagesFetched: [pageUrl],
  findings: [],
};

  const jsonLd = readJsonLd(html);
  const text = htmlToText(html);
  draft.name = choosePracticeName(html, pageUrl, jsonLd.name || "");
  if (jsonLd.phone) draft.phone = jsonLd.phone;
  if (jsonLd.address && hasZip(jsonLd.address)) draft.address = jsonLd.address;
  draft.hours = combineHours(jsonLd.hours || "", text);

  if (!draft.phone) draft.phone = findPhone(text);
  if (!draft.address) draft.address = findPostalAddress(html);

  const links = extractContactLinks(html);
  draft.email = links.email;
  draft.textPhone = links.textPhone;
  draft.bookingUrl = links.bookingUrl;
  draft.services = findServices(text);
  draft.insurance = findInsurance(text);
  draft.directions = locationDirections(text);
  draft.bookingNote = findSnippet(text, /\b(new patients?|appointments?|book online|request an appointment|call to schedule)\b/i);
  draft.about = findAbout(text);

  draft.findings = buildFindings(draft, text);
  return trimDraft(draft);
}

export function mergeDrafts(pages: PracticeDraft[]): PracticeDraft {
  const [first, ...rest] = pages;
  const merged: PracticeDraft = {
    ...first,
    services: [...first.services],
    insurance: [...first.insurance],
    pagesFetched: pages.flatMap((page) => page.pagesFetched),
    findings: pages.flatMap((page) => page.findings || []),
  };
  for (const page of rest) {
    for (const key of ["name", "phone", "address", "hours", "directions", "bookingNote", "about", "email", "textPhone", "bookingUrl"] as const) {
      if (!merged[key] && page[key]) merged[key] = page[key];
    }
    merged.services = unique([...merged.services, ...page.services]);
    merged.insurance = unique([...merged.insurance, ...page.insurance]);
  }
  return merged;
}

const PAGE_CAP = 8;

export function campaignHomes(url: URL): URL[] {
  const host = url.hostname.toLowerCase();
  const prefix = ["lp.", "landing.", "go.", "promo."].find((item) => host.startsWith(item));
  if (!prefix) return [];
  const apex = host.slice(prefix.length);
  return [new URL(`https://www.${apex}/`), new URL(`https://${apex}/`)];
}

export function robotsAllows(robots: string, path: string): boolean {
  const lines = robots.split(/\r?\n/);
  let applies = false;
  const disallows: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    const agent = trimmed.match(/^user-agent:\s*(.+)$/i);
    if (agent) {
      const name = agent[1].trim().toLowerCase();
      applies = name === "*" || name.includes("dgtldentalbot");
      continue;
    }
    if (!applies) continue;
    const disallow = trimmed.match(/^disallow:\s*(.*)$/i);
    if (disallow) disallows.push(disallow[1].trim());
  }
  return !disallows.some((rule) => rule && (path === rule || path.startsWith(rule)));
}

export async function scrapePractice(rawUrl: string): Promise<PracticeDraft> {
  const bundled = bundledSample(rawUrl);
  if (bundled) return bundled;

  const firstUrl = validatePublicHttpUrl(rawUrl);
  const firstHtml = await fetchHtml(firstUrl);
  const first = extractPractice(firstHtml, firstUrl.toString());

  const extras: PracticeDraft[] = [first];
  const deadline = Date.now() + 18_000;
  const seen = new Set<string>([firstUrl.href]);
  const robotsCache = new Map<string, string>();
  const queue = [...crawlTargets(firstHtml, firstUrl), ...campaignHomes(firstUrl)];
  for (const home of campaignHomes(firstUrl)) queue.push(...await sitemapLinks(home.origin));
  queue.push(...await sitemapLinks(firstUrl.origin));

  for (const next of queue) {
    if (extras.length >= PAGE_CAP || Date.now() > deadline) break;
    if (seen.has(next.href) || next.host !== firstUrl.host && !campaignHomes(firstUrl).some((home) => home.host === next.host)) continue;
    seen.add(next.href);
    try {
      validatePublicHttpUrl(next.toString());
      if (!(await robotsOk(next, robotsCache))) continue;
      const html = await fetchHtml(next);
      extras.push(extractPractice(html, next.toString()));
      if (next.host !== firstUrl.host) queue.push(...crawlTargets(html, next).slice(0, 3));
    } catch {
      // A missing page is normal.
    }
  }
  return mergeDrafts(extras);
}

async function robotsOk(url: URL, cache: Map<string, string>): Promise<boolean> {
  if (!cache.has(url.origin)) {
    try {
      const response = await fetch(new URL("/robots.txt", url.origin), { signal: AbortSignal.timeout(4000) });
      cache.set(url.origin, response.ok ? (await response.text()).slice(0, 100_000) : "");
    } catch {
      cache.set(url.origin, "");
    }
  }
  return robotsAllows(cache.get(url.origin) || "", url.pathname);
}

async function sitemapLinks(origin: string): Promise<URL[]> {
  try {
    const response = await fetch(new URL("/sitemap.xml", origin), { signal: AbortSignal.timeout(4000) });
    if (!response.ok) return [];
    const xml = (await response.text()).slice(0, 200_000);
    return [...xml.matchAll(/<loc>([^<]+)<\/loc>/gi)]
      .map((match) => {
        try {
          return new URL(match[1].trim());
        } catch {
          return null;
        }
      })
      .filter((url): url is URL => Boolean(url && /contact|about|service|insurance|team|hour|patient|emergency/i.test(url.pathname)))
      .slice(0, 6);
  } catch {
    return [];
  }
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
        if (!found.hours) found.hours = hoursFromSchemaNode(node as Record<string, unknown>);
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

function findServices(text: string): string[] {
  return unique(SERVICE_PATTERNS.filter((item) => item.test.test(text)).map((item) => item.label)).filter((label) =>
    SERVICES.includes(label),
  );
}

const AMBIGUOUS_INSURERS = new Set(["Guardian", "Principal", "Spirit", "Renaissance"]);

function findInsurance(text: string): string[] {
  return INSURERS.filter((name) => insuranceMentionIsAccepted(text, name));
}

function insuranceMentionIsAccepted(text: string, name: string): boolean {
  const pattern = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "ig");
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    const before = text.slice(Math.max(0, index - 70), index);
    const around = text.slice(Math.max(0, index - 80), index + name.length + 80);
    if (/\b(not|no longer|don't|do not|cannot|can't|unable|isn't|out[- ]of[- ]network|non-participating)\b/i.test(before)) {
      continue;
    }
    if (AMBIGUOUS_INSURERS.has(name)) {
      const typed = text.slice(index, index + name.length);
      if (typed !== name) continue;
      if (!/\b(dental|insurance|plan|ppo|benefits|accepted)\b/i.test(around)) continue;
    }
    return true;
  }
  return false;
}

function extractContactLinks(html: string): { email: string; textPhone: string; bookingUrl: string } {
  const mailto = html.match(/mailto:([^"'?\s>]+)/i);
  const sms = html.match(/sms:\+?(\d{10,11})/i);
  const booking = html.match(/https?:\/\/[^"'>\s]*(?:revenuewell|nexhealth|zocdoc|localmed|solutionreach|weavehelp|modento)[^"'>\s]*/i);
  return {
    email: mailto ? decodeURIComponent(mailto[1]) : "",
    textPhone: sms ? formatPhone(sms[1]) : "",
    bookingUrl: booking ? booking[0] : "",
  };
}

function crawlTargets(html: string, base: URL): URL[] {
  const found: URL[] = [];
  const contact = contactPageUrl(html, base);
  if (contact) found.push(contact);
  const links = [...html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi)];
  const ranked = [/insurance|plans|payment|financing/i, /new-patient|first-visit|patient-info/i, /team|about|doctor|our-practice/i, /services|treatment/i];
  for (const pattern of ranked) {
    for (const link of links) {
      let url: URL;
      try {
        url = new URL(link[1], base);
      } catch {
        continue;
      }
      if (url.host !== base.host || (url.protocol !== "http:" && url.protocol !== "https:")) continue;
      if (pattern.test(`${url.pathname} ${link[0]}`)) found.push(url);
    }
  }
  return found.slice(0, 4);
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
    name: draft.name.slice(0, FIELD_LIMITS.name),
    phone: draft.phone.slice(0, FIELD_LIMITS.phone),
    address: draft.address.slice(0, FIELD_LIMITS.address),
    hours: draft.hours.slice(0, FIELD_LIMITS.hours),
    directions: locationDirections(draft.directions),
    bookingNote: draft.bookingNote.slice(0, FIELD_LIMITS.booking),
    about: draft.about.slice(0, FIELD_LIMITS.about),
  };
}

function buildFindings(draft: PracticeDraft, text: string): Finding[] {
  const rows: { field: string; label: string; value: string; confidence: number }[] = [
    { field: "name", label: "Practice name", value: draft.name, confidence: 0.8 },
    { field: "phone", label: "Phone", value: draft.phone, confidence: draft.phone ? 0.9 : 0 },
    { field: "address", label: "Address", value: draft.address, confidence: 0.75 },
    { field: "hours", label: "Hours", value: draft.hours, confidence: 0.7 },
    { field: "email", label: "Email", value: draft.email, confidence: 0.9 },
    { field: "textPhone", label: "Text number", value: draft.textPhone, confidence: 0.9 },
    { field: "bookingUrl", label: "Booking link", value: draft.bookingUrl, confidence: 0.85 },
  ];
  return rows.filter((row) => row.value.trim()).map((row) => ({
    field: row.field,
    label: row.label,
    value: row.value.slice(0, 240),
    snippet: snippetFor(text, row.value),
    url: draft.sourceUrl,
    confidence: row.confidence,
  }));
}

function snippetFor(text: string, value: string): string {
  const needle = value.split("\n")[0].slice(0, 40).trim();
  const index = needle ? text.toLowerCase().indexOf(needle.toLowerCase()) : -1;
  if (index < 0) return needle;
  return text.slice(Math.max(0, index - 30), index + needle.length + 50).replace(/\s+/g, " ").trim();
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

export function fetchPublicHtml(raw: string): Promise<string> {
  return fetchHtml(validatePublicHttpUrl(raw));
}
