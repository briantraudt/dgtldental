// Keep callback emails free of visitor identity, contact details and free-text reasons.
// Details stay inside the authenticated practice dashboard.
export const callbackNotification = {
  subject: "New callback request in DGTL Dental",
  html: '<div style="font-family: sans-serif; max-width: 520px; color: #243056;"><h2>New callback request</h2><p>A website visitor has requested a callback. Sign in to your DGTL Dental dashboard to review and respond.</p><p><a href="https://www.dgtldental.com/dashboard">Open your dashboard</a></p></div>',
} as const;

// Only the DGTL transactional mailbox is authorized. Domain verification alone
// does not prove delivery; the release still requires an internal receipt test.
export function isDGTLCallbackFrom(value: string | undefined): boolean {
  const normalized = (value || "").trim().toLowerCase();
  return normalized === "hello@dgtldental.com" || normalized === "dgtl dental <hello@dgtldental.com>";
}

// Resend honors the same key for 24 hours within one sending account.
// Hash the saved request and recipient, without sending raw IDs or emails in headers.
export async function callbackIdempotencyKey(leadId: string, to: string): Promise<string> {
  if (!leadId.trim() || !to.trim()) throw new Error("Callback notification route is missing");
  const input = new TextEncoder().encode(JSON.stringify([leadId.trim(), to.trim()]));
  const hash = await crypto.subtle.digest("SHA-256", input);
  return "dgtl-callback/" + Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
}
