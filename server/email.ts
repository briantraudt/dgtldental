import type { Env } from "./env.js";
import { callbackNotification, isDGTLCallbackFrom, callbackIdempotencyKey } from "../supabase/functions/_shared/callback-notification.ts";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function sendSetupReminder(
  env: Env,
  input: { to: string; practiceName: string; missing: string[]; clinicId?: string; token?: string },
): Promise<{ ok: boolean; error?: string }> {
  if (!env.resendApiKey) return { ok: false, error: "RESEND_API_KEY is not set" };
  const items = input.missing.length ? input.missing.map((item) => `<li>${escapeHtml(item)}</li>`).join("") : "<li>You're ready to review the chat.</li>";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.resendFrom,
      to: [input.to],
      subject: `Finish setting up ${input.practiceName}`,
      html: `<div style="font-family: sans-serif; color: #243056;"><p>Your chat still needs:</p><ul>${items}</ul><p>Open the dashboard to save a draft or go live. Your saved office details were not changed.</p>${input.clinicId && input.token ? `<p><a href="https://www.dgtldental.com/unsubscribe?clinic=${encodeURIComponent(input.clinicId)}&token=${encodeURIComponent(input.token)}">Unsubscribe from setup reminders</a></p>` : ""}</div>`,
    }),
  });
  if (!response.ok) return { ok: false, error: await response.text() };
  return { ok: true };
}

export async function sendLeadEmail(
  env: Env,
  input: { to: string; leadId: string },
): Promise<{ ok: boolean; error?: string }> {
  if (!env.resendApiKey) return { ok: false, error: "RESEND_API_KEY is not set" };
  if (!isDGTLCallbackFrom(env.resendFrom)) return { ok: false, error: "DGTL callback sender is not configured" };
  if (!input.to.trim()) return { ok: false, error: "Practice email is missing" };
  if (!input.leadId?.trim()) return { ok: false, error: "Callback notification route is missing" };
  try {
    const key = await callbackIdempotencyKey(input.leadId, input.to);
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": key,
      },
      body: JSON.stringify({
        from: env.resendFrom,
        to: [input.to.trim()],
        ...callbackNotification,
      }),
    });
    if (!response.ok) return { ok: false, error: `Email provider returned ${response.status}` };
    return { ok: true };
  } catch {
    return { ok: false, error: "Email provider request failed" };
  }
}
