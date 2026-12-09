import { FIELD_LIMITS } from "./field-limits.js";

const LOCATION = /\b(?:located|location|intersection|cross streets?|next to|across from|behind|beside|parking|park in|suite|floor|building|landmark|exit|highway|freeway|between|corner of|just (?:north|south|east|west|off)|north of|south of|east of|west of|ranch road)\b|\bste\.|\brm\s?\d+|\brr\s?\d+|\bfm\s?\d+|\bih-?\d+|\bi-\d+/i;
const STRONG = /\b(?:intersection|next to|across from|behind|beside|parking|suite|floor|landmark|corner of|ranch road)\b|\bste\.|\brm\s?\d+|\brr\s?\d+|\bfm\s?\d+/i;
const PROMO = /\b(refreshing|friendliness|blend of|committed to|proud|smiles?|state-of-the-art|welcome|passionate|dedicated to|world-class|big city|small town|technology|beautiful)\b/i;
const ABBR = /\b(?:ste|st|dr|mr|mrs|ms|rd|ave|blvd|apt|no|fig)\.$/i;

export function splitSentences(text: string): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  const parts: string[] = [];
  let start = 0;
  for (let index = 0; index < normalized.length; index += 1) {
    const mark = normalized[index];
    if (mark !== "." && mark !== "!" && mark !== "?") continue;
    const piece = normalized.slice(start, index + 1);
    if (mark === "." && ABBR.test(piece)) continue;
    const next = normalized[index + 1];
    if (next && next !== " ") continue;
    const sentence = piece.trim();
    if (sentence) parts.push(sentence);
    start = index + 1;
  }
  const rest = normalized.slice(start).trim();
  if (rest) parts.push(rest);
  return parts;
}

function isLocationSentence(sentence: string): boolean {
  if (!LOCATION.test(sentence)) return false;
  if (PROMO.test(sentence) && !STRONG.test(sentence)) return false;
  return true;
}

function fitSentence(sentence: string, max: number): string {
  if (sentence.length <= max) return sentence;
  const window = sentence.slice(0, max + 1);
  const clause = Math.max(window.lastIndexOf(", "), window.lastIndexOf("; "));
  const space = window.lastIndexOf(" ");
  const cut = clause >= 40 ? clause : space;
  if (cut <= 0) return "";
  return sentence.slice(0, cut).replace(/[,;:\s]+$/, "").trim();
}

export function locationDirections(text: string, max = FIELD_LIMITS.directions): string {
  const kept: string[] = [];
  for (const sentence of splitSentences(text)) {
    if (!isLocationSentence(sentence)) continue;
    const room = max - (kept.join(" ").length ? kept.join(" ").length + 1 : 0);
    if (room < 20) break;
    const fitted = sentence.length <= room ? sentence : fitSentence(sentence, room);
    if (!fitted) continue;
    const next = [...kept, fitted].join(" ");
    if (next.length > max) break;
    kept.push(fitted);
    if (fitted.length < sentence.length) break;
  }
  return kept.join(" ");
}
