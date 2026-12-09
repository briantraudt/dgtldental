import type { Env } from "./env.js";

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
  input: { to: string; practiceName: string; visitorName: string; contact: string; reason: string },
): Promise<{ ok: boolean; error?: string }> {
  if (!env.resendApiKey) return { ok: false, error: "RESEND_API_KEY is not set" };

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.resendFrom,
      to: [input.to],
      subject: `New website lead for ${input.practiceName}`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 520px; margin: 0 auto; color: #243056;">
          <h2 style="font-size: 18px;">New lead from your DGTL chat</h2>
          <p><strong>Name</strong><br>${escapeHtml(input.visitorName)}</p>
          <p><strong>Contact</strong><br>${escapeHtml(input.contact)}</p>
          <p><strong>Reason</strong><br>${escapeHtml(input.reason)}</p>
          <p style="color: #667;">They asked the office to call. This note does not include health details.</p>
        </div>
      `,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    return { ok: false, error: `Email provider returned ${response.status}: ${detail.slice(0, 180)}` };
  }
  return { ok: true };
}
