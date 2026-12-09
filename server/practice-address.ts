const STREET_TYPES = [
  "Ranch Road",
  "Ranch Rd",
  "County Road",
  "County Rd",
  "Farm to Market",
  "Circle",
  "Court",
  "Place",
  "Trail",
  "Street",
  "Avenue",
  "Boulevard",
  "Parkway",
  "Highway",
  "Drive",
  "Lane",
  "Loop",
  "Road",
  "Way",
  "Ave",
  "Blvd",
  "Pkwy",
  "Hwy",
  "Ctr",
  "Ct",
  "Pl",
  "Trl",
  "St",
  "Dr",
  "Ln",
  "Rd",
  "FM",
  "RM",
  "RR",
];

const STREET = STREET_TYPES.map((type) => type.replace(/ /g, "\\s+")).join("|");

const ADDRESS_PATTERN = new RegExp(
  String.raw`\b\d{1,6}\s+(?:[A-Za-z0-9.'#-]+\s+){0,6}(?:${STREET})\.?(?:\s+\d{1,6})?(?:\s+(?:North|South|East|West|[NSEW]))?` +
    String.raw`\s*,?\s*(?:(?:Ste|Suite|Unit|Apt|#)\.?\s*[A-Za-z0-9-]+\s*,?\s*)?` +
    String.raw`[A-Za-z][A-Za-z .'-]{1,40}?,?\s+[A-Z]{2}\s+\d{5}(?:-\d{4})?\b`,
  "i",
);

export function hasZip(value: string): boolean {
  return /\b\d{5}(?:-\d{4})?\b/.test(value);
}

export function findPostalAddress(html: string): string {
  const candidates = [
    microdataAddress(html),
    tagAddress(html),
    ...mapAddresses(html),
    ...blockAddresses(html),
    addressInText(visibleText(html)),
  ].filter((item) => item && hasZip(item));
  return tidy(candidates.sort((a, b) => score(b) - score(a))[0] || "");
}

export function contactPageUrl(html: string, base: URL): URL | null {
  const links = [...html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
  let best: { url: URL; score: number } | null = null;
  for (const link of links) {
    const href = decode(link[1]).trim();
    const label = visibleText(link[2]).toLowerCase();
    if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) {
      continue;
    }
    let url: URL;
    try {
      url = new URL(href, base);
    } catch {
      continue;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") continue;
    if (url.host !== base.host) continue;
    if (url.pathname === base.pathname && url.search === base.search) continue;
    const haystack = `${url.pathname} ${label}`.toLowerCase();
    let rank = 0;
    if (/\b(contact|contact-us|contact\.php)\b/.test(haystack)) rank = 5;
    else if (/\b(location|directions|visit|find-us|our-office)\b/.test(haystack)) rank = 4;
    else if (/\babout\b/.test(haystack)) rank = 2;
    if (rank === 0 || (best && rank <= best.score)) continue;
    best = { url, score: rank };
  }
  return best?.url || null;
}

function score(address: string): number {
  let value = 0;
  if (/\b(?:ste|suite|unit|apt)\b/i.test(address)) value += 2;
  if (/\b(?:ranch|road|street|avenue|boulevard|drive|lane|highway|parkway)\b/i.test(address)) value += 3;
  if (address.length < 100) value += 1;
  return value;
}

function microdataAddress(html: string): string {
  const street = itemprop(html, "streetAddress");
  const city = itemprop(html, "addressLocality");
  const region = itemprop(html, "addressRegion");
  const postal = itemprop(html, "postalCode");
  return [street, city, region, postal].filter(Boolean).join(", ");
}

function itemprop(html: string, name: string): string {
  const match = html.match(new RegExp(`itemprop=["']${name}["'][^>]*>([^<]+)`, "i"));
  return match ? clean(match[1]) : "";
}

function tagAddress(html: string): string {
  const match = html.match(/<address\b[^>]*>([\s\S]*?)<\/address>/i);
  return match ? addressInText(visibleText(match[1])) : "";
}

function mapAddresses(html: string): string[] {
  const urls = html.match(/https?:\/\/(?:www\.)?(?:google\.[a-z.]+|maps\.google\.[a-z.]+)[^"'<\s]*/gi) || [];
  return urls.map((raw) => {
    const decoded = decodeURIComponent(raw.replace(/&amp;/g, "&")).replace(/\+/g, " ");
    let target = "";
    try {
      const url = new URL(decoded);
      target = url.searchParams.get("q") || url.searchParams.get("query") || url.searchParams.get("daddr") || "";
      if (!target) {
        const place = url.pathname.match(/\/maps\/place\/([^/]+)/i);
        if (place) target = place[1];
      }
    } catch {
      target = decoded;
    }
    return addressInText(target.replace(/\+/g, " "));
  });
}

function blockAddresses(html: string): string[] {
  const blocks = html.match(/<(?:div|footer|section|p|span)\b[^>]*(?:id|class)=["'][^"']*(?:address|footer|contact|location)[^"']*["'][^>]*>[\s\S]*?<\/(?:div|footer|section|p|span)>/gi) || [];
  return blocks.map((block) => addressInText(visibleText(block)));
}

function addressInText(text: string): string {
  const flat = text.replace(/\|/g, ", ").replace(/\s+/g, " ").trim();
  const found: string[] = [];
  let rest = flat;
  while (rest) {
    const match = rest.match(ADDRESS_PATTERN);
    if (!match || match.index === undefined) break;
    const candidate = clean(match[0]);
    const parts = candidate.split(" ");
    const phoneTail = /^\d{4}$/.test(parts[0] || "") && /^\d{3,6}$/.test(parts[1] || "");
    if (!phoneTail && hasZip(candidate)) found.push(candidate);
    rest = rest.slice(match.index + Math.max(parts[0]?.length || 1, 1));
  }
  return found.sort((a, b) => score(b) - score(a))[0] || "";
}

function visibleText(html: string): string {
  return decode(html)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
}

function tidy(value: string): string {
  if (!value) return "";
  return clean(value).replace(/([A-Za-z0-9])\s+([A-Z][a-z]+),\s*([A-Z]{2})\s+(\d{5}(?:-\d{4})?)/, "$1, $2, $3 $4");
}

function clean(value: string): string {
  return decode(value).replace(/\s+/g, " ").replace(/\s*,\s*/g, ", ").replace(/,+/g, ",").replace(/\s+,/g, ",").trim();
}

function decode(value: string): string {
  return value
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}
