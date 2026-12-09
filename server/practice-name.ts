const GENERIC = [
  /^dentists?\s+in\b/i,
  /\bbest\s+dentists?\b/i,
  /\bnear me\b/i,
  /^family\s+dentistry\.?$/i,
  /^family\s+dental\.?$/i,
  /^dentist\.?$/i,
  /^dental\s+(office|care|practice|services)\.?$/i,
  /^find\s+a\s+dentist\b/i,
  /^welcome\b/i,
  /^home\.?$/i,
  /^new\s+patients?\b/i,
  /^restore\s+your\s+smile\b/i,
  /^dental\s+care\b/i,
];

const DOMAIN_WORDS = [
  "orthodontics",
  "orthodontic",
  "pediatric",
  "pediatrics",
  "dentistry",
  "children",
  "associates",
  "lakeside",
  "hillside",
  "riverside",
  "parkway",
  "downtown",
  "cosmetic",
  "implants",
  "implant",
  "wellness",
  "dentist",
  "dental",
  "family",
  "smiles",
  "smile",
  "clinic",
  "center",
  "centre",
  "austin",
  "dallas",
  "houston",
  "boerne",
  "gentle",
  "modern",
  "bright",
  "country",
  "health",
  "group",
  "creek",
  "river",
  "north",
  "south",
  "east",
  "west",
  "texas",
  "lake",
  "hill",
  "park",
  "oaks",
  "oak",
  "pine",
  "care",
].sort((a, b) => b.length - a.length);

export function isGenericPracticeName(name: string): boolean {
  const value = name.replace(/\s+/g, " ").trim();
  if (value.length < 2 || value.length > 80) return true;
  return GENERIC.some((pattern) => pattern.test(value));
}

export function choosePracticeName(html: string, pageUrl: string, jsonLdName = ""): string {
  const candidates = [
    jsonLdName,
    metaContent(html, "og:site_name"),
    logoOrHeaderName(html),
    nameFromHostname(pageUrl),
    copyrightName(html),
    ...titleParts(html),
    headingName(html),
  ];
  for (const candidate of candidates) {
    const cleaned = tidyName(candidate);
    if (cleaned && !isGenericPracticeName(cleaned)) return cleaned;
  }
  return nameFromHostname(pageUrl);
}

function tidyName(value: string): string {
  return decode(value)
    .replace(/\s+/g, " ")
    .replace(/\s+logo$/i, "")
    .replace(/^logo\s+/i, "")
    .trim();
}

function metaContent(html: string, property: string): string {
  const patterns = [
    new RegExp(`<meta[^>]+property=["']${property}["'][^>]+content=["']([^"']+)`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${property}["']`, "i"),
    new RegExp(`<meta[^>]+name=["']${property}["'][^>]+content=["']([^"']+)`, "i"),
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) return match[1];
  }
  return "";
}

function logoOrHeaderName(html: string): string {
  const alts = [...html.matchAll(/<img\b[^>]*alt=["']([^"']+)["'][^>]*>/gi)].map((match) => match[1]);
  const logo = alts.find((alt) => /\blogo\b/i.test(alt) && !isGenericPracticeName(tidyName(alt)));
  if (logo) return logo;
  const header = html.match(/<header\b[\s\S]{0,2500}?<\/header>/i)?.[0] || "";
  const headerAlt = [...header.matchAll(/alt=["']([^"']+)["']/gi)].map((match) => match[1]).find((alt) => !isGenericPracticeName(tidyName(alt)));
  return headerAlt || "";
}

function copyrightName(html: string): string {
  const text = html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " ");
  const match = text.match(/(?:©|\(c\)|copyright)\s*(?:\d{4}\s*)?([A-Z][A-Za-z0-9&.'’ -]{2,60})/);
  return match?.[1]?.replace(/\s+(all rights reserved|inc|llc)\.?$/i, "").trim() || "";
}

function titleParts(html: string): string[] {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "";
  return decode(title)
    .split(/\s*[|–—]\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function headingName(html: string): string {
  const heading = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || "";
  return heading.replace(/<[^>]+>/g, " ");
}

export function nameFromHostname(pageUrl: string): string {
  let host = "";
  try {
    host = new URL(pageUrl).hostname.replace(/^www\./, "");
  } catch {
    host = pageUrl;
  }
  const labels = host
    .toLowerCase()
    .split(".")
    .filter((label) => !["www", "lp", "app", "m", "go", "com", "net", "org"].includes(label));
  const stem = (labels[0] || "").replace(/[^a-z0-9]/g, "");
  const words: string[] = [];
  let rest = stem;
  while (rest.length > 0) {
    const word = DOMAIN_WORDS.find((item) => rest.startsWith(item));
    if (word) {
      words.push(word);
      rest = rest.slice(word.length);
      continue;
    }
    const next = DOMAIN_WORDS
      .map((item) => rest.indexOf(item))
      .filter((index) => index > 0)
      .sort((a, b) => a - b)[0];
    if (next === undefined) {
      words.push(rest);
      break;
    }
    words.push(rest.slice(0, next));
    rest = rest.slice(next);
  }
  return words.filter((word) => word.length > 1).map(titleWord).join(" ");
}

function titleWord(word: string): string {
  if (word === "tx") return "TX";
  return word.charAt(0).toUpperCase() + word.slice(1);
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
