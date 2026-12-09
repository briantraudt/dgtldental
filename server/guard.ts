const EMERGENCY =
  /\b(can(?:not|'t) breathe|cannot breath|not breathing|chest pain|unconscious|unresponsive|severe bleeding|heart attack|stroke|anaphylaxis|suicidal|call 911)\b/i;

const ADVICE =
  /\b(diagnos\w*|what(?:'s| is) wrong with|should i take|what should i take|which medicine|antibiotic|prescription|am i infected|is it infected|treatment plan|do i need)\b/i;

const SYMPTOM_SHARE =
  /\b(it hurts|i(?:'m| am) in pain|hurts when|my (?:tooth|teeth|gum|gums|jaw|mouth) (?:hurts|hurt|ached|ache|is swollen|are swollen|is bleeding|are bleeding)|swelling|swollen|throbbing|pus|abscess|fever|bleeding gum|toothache)\b/i;

export const REDACTED_VISITOR_TEXT =
  "[Visitor mentioned a health concern. The details were not saved.]";

export const REDACTED_LEAD_REASON =
  "Asked about a health concern. Please call them. Details were not saved.";

export function sharesHealthDetails(text: string): boolean {
  return EMERGENCY.test(text) || ADVICE.test(text) || SYMPTOM_SHARE.test(text);
}

export function isEmergency(text: string): boolean {
  return EMERGENCY.test(text);
}

export function isAdviceRequest(text: string): boolean {
  return ADVICE.test(text) || SYMPTOM_SHARE.test(text);
}

export function redactVisitorText(text: string): string {
  if (sharesHealthDetails(text)) return REDACTED_VISITOR_TEXT;
  return stripIdentifiers(text).slice(0, 500);
}

export function stripIdentifiers(text: string): string {
  return text
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[id removed]")
    .replace(/\b(?:\d{1,2}[/-]){2}\d{2,4}\b/g, "[date removed]")
    .replace(/\b(?:my name is|i am|i'm)\s+[A-Za-z]+(?:\s+[A-Za-z]+){0,2}\b/gi, "[name removed]")
    .replace(/\b\d{6,}\b/g, "[number removed]");
}

export function redactLeadReason(text: string): string {
  const trimmed = text.trim().slice(0, 300);
  return sharesHealthDetails(trimmed) ? REDACTED_LEAD_REASON : trimmed;
}
