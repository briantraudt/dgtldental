const DAY =
  "(?:mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?|mon|tues?|wed|thu(?:rs?)?|fri|sat|sun)";
const LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const DAY_INDEX: Record<string, number> = {
  monday: 0,
  mon: 0,
  tuesday: 1,
  tue: 1,
  tues: 1,
  wednesday: 2,
  wed: 2,
  thursday: 3,
  thu: 3,
  thur: 3,
  thurs: 3,
  friday: 4,
  fri: 4,
  saturday: 5,
  sat: 5,
  sunday: 6,
  sun: 6,
};

export function combineHours(schemaHours: string, pageText: string): string {
  const primary = parseSchedule(schemaHours);
  const extra = parseSchedule(cleanHoursBlob(pageText));
  const days = new Map(primary);
  const source = days.size > 0 ? extra : extra;
  if (days.size === 0) {
    for (const [day, value] of source) days.set(day, value);
  } else {
    for (const [day, value] of source) {
      if (!days.has(day) && (value === "Closed" || value === "By appointment")) days.set(day, value);
    }
  }
  return formatSchedule(days);
}

export function hoursFromSchemaNode(node: Record<string, unknown>): string {
  const days = new Map<number, string>();
  if (Array.isArray(node.openingHoursSpecification)) {
    for (const spec of node.openingHoursSpecification) {
      if (!spec || typeof spec !== "object") continue;
      const item = spec as Record<string, unknown>;
      const listed = dayList(item.dayOfWeek);
      const value = clockRange(String(item.opens || ""), String(item.closes || ""));
      if (!value) continue;
      for (const day of listed) days.set(day, value);
    }
  }
  const rawHours = node.openingHours;
  const blobs = Array.isArray(rawHours) ? rawHours.map(String) : typeof rawHours === "string" ? [rawHours] : [];
  for (const blob of blobs) {
    for (const [day, value] of parseSchedule(blob.replace(/\bMo\b/g, "Mon").replace(/\bTu\b/g, "Tue").replace(/\bWe\b/g, "Wed").replace(/\bTh\b/g, "Thu").replace(/\bFr\b/g, "Fri").replace(/\bSa\b/g, "Sat").replace(/\bSu\b/g, "Sun"))) {
      if (!days.has(day)) days.set(day, value);
    }
  }
  return formatSchedule(days);
}

export function cleanHoursBlob(text: string): string {
  return text
    .replace(/\([^)]*(?:opens|new tab|google maps|accessibility)[^)]*\)/gi, " ")
    .replace(/\bopens google maps in a new tab\b/gi, " ")
    .replace(/\bget directions\b/gi, " ")
    .replace(/\bcall now\b/gi, " ")
    .replace(/(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/g, " ")
    .replace(/\d{1,6}\s+[A-Za-z0-9.'’\-\s]{2,40}\b(?:street|st|avenue|ave|road|rd|boulevard|blvd|drive|dr|lane|ln|way|parkway|pkwy|highway|hwy|ranch)\b[^|;]{0,80}?\b[A-Z]{2}\b\s+\d{5}(?:-\d{4})?/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseSchedule(text: string): Map<number, string> {
  const cleaned = cleanHoursBlob(text).replace(/[|;]+/g, " ");
  const days = new Map<number, string>();
  const pattern = new RegExp(
    `\\b((?:${DAY}\\s*(?:to|through|-|–|—|,|&|and)\\s*)*${DAY})\\b\\s*[,:]?\\s*(by appointment|closed|\\d{1,2}(?::\\d{2})?\\s*(?:a\\.?m\\.?|p\\.?m\\.?)?\\s*(?:to|-|–|—)\\s*\\d{1,2}(?::\\d{2})?\\s*(?:a\\.?m\\.?|p\\.?m\\.?)?)`,
    "gi",
  );
  for (const match of cleaned.matchAll(pattern)) {
    const listed = daysFromPhrase(match[1]);
    const value = statusFrom(match[2]);
    if (!value || listed.length === 0) continue;
    for (const day of listed) days.set(day, value);
  }
  return days;
}

function daysFromPhrase(phrase: string): number[] {
  const pieces = phrase.split(/\s*(?:,|&|\band\b)\s*/i).map((piece) => piece.trim()).filter(Boolean);
  const days: number[] = [];
  for (const piece of pieces) {
    const range = piece.split(/\s*(?:to|through|-|–|—)\s*/i).map((part) => part.trim()).filter(Boolean);
    if (range.length === 2) {
      const start = dayIndex(range[0]);
      const end = dayIndex(range[1]);
      if (start === null || end === null) continue;
      for (let day = start; day <= end; day += 1) days.push(day);
    } else {
      const day = dayIndex(piece);
      if (day !== null) days.push(day);
    }
  }
  return [...new Set(days)];
}

function dayList(value: unknown): number[] {
  const items = Array.isArray(value) ? value : [value];
  return items.flatMap((item) => {
    const text = String(item || "").replace(/https?:\/\/schema\.org\//i, "");
    const day = dayIndex(text);
    return day === null ? [] : [day];
  });
}

function dayIndex(word: string): number | null {
  const key = word.toLowerCase().replace(/\./g, "").trim();
  return key in DAY_INDEX ? DAY_INDEX[key] : null;
}

function statusFrom(rest: string): string | null {
  const value = rest.trim();
  if (/^by appointment\b/i.test(value)) return "By appointment";
  if (/^closed\b/i.test(value)) return "Closed";
  const times = value.match(/(\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)?)\s*(?:to|-|–|—)\s*(\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)?)/i);
  if (!times) return null;
  const start = clock(times[1], times[2]);
  const end = clock(times[2]);
  if (!start || !end) return null;
  return `${formatClock(start)}–${formatClock(end)}`;
}

function clockRange(opens: string, closes: string): string {
  const start = clock(opens);
  const end = clock(closes);
  if (!start || !end) return "";
  return `${formatClock(start)}–${formatClock(end)}`;
}

function clock(token: string, other = ""): { hour: number; minute: number } | null {
  const match = token.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = match[2] ? Number(match[2]) : 0;
  let meridiem = (match[3] || "").toLowerCase();
  if (!meridiem) {
    const otherMeridiem = (other.match(/a\.?m\.?|p\.?m\.?/i)?.[0] || "").toLowerCase();
    if (hour >= 13 || (minute > 0 && hour > 12)) {
      meridiem = "";
    } else if (otherMeridiem.startsWith("p") && hour >= 8 && hour <= 11) {
      meridiem = "a";
    } else if (hour <= 7) {
      meridiem = "p";
    }
  }
  if (meridiem.startsWith("p") && hour < 12) hour += 12;
  if (meridiem.startsWith("a") && hour === 12) hour = 0;
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

function formatClock(value: { hour: number; minute: number }): string {
  const suffix = value.hour >= 12 ? "PM" : "AM";
  const hour = value.hour % 12 || 12;
  if (value.minute === 0) return `${hour} ${suffix}`;
  return `${hour}:${String(value.minute).padStart(2, "0")} ${suffix}`;
}

export type HourStatus = "open" | "closed" | "appointment" | "unset";
export type HourDay = {
  day: "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
  status: HourStatus;
  open: string;
  close: string;
};

const DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export function emptyWeek(): HourDay[] {
  return DAY_KEYS.map((day) => ({ day, status: "unset", open: "08:00", close: "17:00" }));
}

export function weekFromHoursText(text: string): HourDay[] {
  const parsed = parseSchedule(text);
  return DAY_KEYS.map((day, index) => {
    const value = parsed.get(index);
    if (!value) return { day, status: "unset" as const, open: "08:00", close: "17:00" };
    if (value === "Closed") return { day, status: "closed" as const, open: "08:00", close: "17:00" };
    if (value === "By appointment") return { day, status: "appointment" as const, open: "08:00", close: "17:00" };
    const times = value.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*[–-]\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i);
    if (!times) return { day, status: "unset" as const, open: "08:00", close: "17:00" };
    return {
      day,
      status: "open" as const,
      open: to24(Number(times[1]), times[2] ? Number(times[2]) : 0, times[3]),
      close: to24(Number(times[4]), times[5] ? Number(times[5]) : 0, times[6]),
    };
  });
}

export function hoursTextFromWeek(week: HourDay[]): string {
  const days = new Map<number, string>();
  week.forEach((row, index) => {
    if (row.status === "closed") days.set(index, "Closed");
    else if (row.status === "appointment") days.set(index, "By appointment");
    else if (row.status === "open") {
      const start = from24(row.open);
      const end = from24(row.close);
      if (start && end) days.set(index, `${formatClock(start)}–${formatClock(end)}`);
    }
  });
  return formatSchedule(days);
}

export function dayStatusLabel(week: HourDay[], dayIndex: number): string {
  const row = week[dayIndex];
  if (!row || row.status === "unset") return "";
  if (row.status === "closed") return "Closed";
  if (row.status === "appointment") return "By appointment";
  const start = from24(row.open);
  const end = from24(row.close);
  if (!start || !end) return "";
  return `${formatClock(start)}–${formatClock(end)}`;
}

function to24(hour: number, minute: number, meridiem: string): string {
  let next = hour;
  const marker = meridiem.toUpperCase();
  if (marker === "PM" && next < 12) next += 12;
  if (marker === "AM" && next === 12) next = 0;
  return `${String(next).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function from24(value: string): { hour: number; minute: number } | null {
  const match = value.match(/^(\d{2}):(\d{2})$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
}

function formatSchedule(days: Map<number, string>): string {
  const lines: string[] = [];
  let day = 0;
  while (day < 7) {
    const value = days.get(day);
    if (!value) {
      day += 1;
      continue;
    }
    let end = day;
    while (end + 1 < 7 && days.get(end + 1) === value) end += 1;
    const label = day === end ? LABELS[day] : `${LABELS[day]}–${LABELS[end]}`;
    lines.push(`${label}: ${value}`);
    day = end + 1;
  }
  return lines.join("\n");
}
