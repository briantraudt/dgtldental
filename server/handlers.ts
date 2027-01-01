import type Stripe from "stripe";
import { answerFromKnowledge, type Knowledge } from "./answer.js";
import {
  customerIdFromCharge,
  idOf,
  locationPriceId,
  portalConfigurationId,
  randomIntegrationId,
  stripeClient,
  syncCustomerAlert,
  syncSubscription,
} from "./billing.js";
import { sendLeadEmail, sendSetupReminder } from "./email.js";
import { officeIssues } from "../src/lib/office-fields.js";
import { answerEducation } from "./education.js";
import { fail, type ApiResult, type Env } from "./env.js";
import { scrapePractice, fetchPublicHtml } from "./scrape.js";
import { requireUser, rpc } from "./supabase.js";

type Headers = Record<string, string | string[] | undefined>;

export type RequestContext = {
  method?: string;
  body: Record<string, unknown>;
  headers: Headers;
  rawBody?: string | Buffer;
};

function subscriptionIdFromInvoice(invoice: Stripe.Invoice): string | null {
  const legacy = invoice as Stripe.Invoice & { subscription?: unknown };
  const direct = idOf(legacy.subscription);
  if (direct) return direct;
  const parent = invoice.parent as { subscription_details?: { subscription?: unknown } } | null;
  return idOf(parent?.subscription_details?.subscription);
}

async function allowRate(env: Env, bucket: string, limit: number, windowSeconds: number): Promise<boolean> {
  if (!env.billingSecret) return true;
  const allowed = await rpc(env, "consume_rate_limit", {
    p_secret: env.billingSecret,
    p_bucket: bucket.slice(0, 160),
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  return allowed === true;
}

function header(headers: Headers, name: string): string {
  const value = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(value)) return value[0] || "";
  return value || "";
}

export function requestOrigin(headers: Headers): string {
  const origin = header(headers, "origin");
  if (/^https?:\/\/[^/]+$/i.test(origin)) return origin;
  const proto = header(headers, "x-forwarded-proto") || "http";
  const host = header(headers, "x-forwarded-host") || header(headers, "host") || "localhost:8080";
  return `${proto}://${host}`;
}

function asKnowledge(row: Record<string, unknown>): Knowledge {
  return {
    name: String(row.name || ""),
    phone: String(row.phone || ""),
    address: String(row.address || ""),
    hours: String(row.hours || ""),
    services: Array.isArray(row.services) ? row.services.map(String) : [],
    insurance: Array.isArray(row.insurance) ? row.insurance.map(String) : [],
    directions: row.directions ? String(row.directions) : "",
    bookingNote: row.bookingNote ? String(row.bookingNote) : "",
    about: row.about ? String(row.about) : "",
    emergency: row.emergency ? String(row.emergency) : "",
    profile: row.profile && typeof row.profile === "object" ? row.profile as Knowledge["profile"] : null,
    qa: Array.isArray(row.qa)
      ? row.qa
          .map((item) => {
            const pair = item as { question?: string; answer?: string };
            return { question: String(pair.question || ""), answer: String(pair.answer || "") };
          })
          .filter((pair) => pair.question && pair.answer)
      : [],
  };
}

async function ownedClinic(env: Env, authorization: string | undefined, clinicId?: string) {
  const session = await requireUser(env, authorization);
  if (!session) return { error: fail(401, "Please log in again.") };
  let query = session.db.from("clinics").select("*").eq("user_id", session.user.id);
  if (clinicId) query = query.eq("clinic_id", clinicId);
  const { data, error } = await query.order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) return { error: fail(500, "Could not load the practice.") };
  if (!data) return { error: fail(404, "No practice was found for this account.") };
  return { session, clinic: data as Record<string, unknown> };
}

export async function handleCheckout(env: Env, req: RequestContext): Promise<ApiResult> {
  if (env.checkoutMode === "coming_soon") {
    return {
      status: 200,
      body: {
        comingSoon: true,
        message: "Paid signup is not open yet. Email hello@dgtldental.com and we will set your office up.",
      },
    };
  }
  const clinicId = String(req.body.clinicId || "");
  const owned = await ownedClinic(env, header(req.headers, "authorization"), clinicId);
  if ("error" in owned && owned.error) return owned.error;
  const { session, clinic } = owned as { session: { user: { email?: string } }; clinic: Record<string, unknown> };
  const status = String(clinic.subscription_status || "");
  if (status === "trialing" || status === "active") {
    return { status: 200, body: { alreadyActive: true } };
  }
  if (status === "past_due" || status === "unpaid" || status === "paused") {
    return { status: 200, body: { needsBilling: true } };
  }

  const stripe = stripeClient(env);
  const email = session.user.email || String(clinic.email || "");
  let customerId = clinic.stripe_customer_id ? String(clinic.stripe_customer_id) : "";
  if (!customerId) {
    const customer = await stripe.customers.create(
      {
        email,
        name: String(clinic.name || "Dental office"),
        metadata: { clinic_id: String(clinic.clinic_id) },
      },
      { idempotencyKey: `dgtl_customer_${clinic.clinic_id}` },
    );
    customerId = customer.id;
    await rpc(env, "attach_stripe_customer", {
      p_secret: env.billingSecret,
      p_clinic_id: clinic.clinic_id,
      p_user_id: (clinic.user_id as string) || null,
      p_customer_id: customerId,
    });
  }

  const origin = requestOrigin(req.headers);
  const checkout = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    client_reference_id: String(clinic.clinic_id),
    line_items: [{ price: await locationPriceId(stripe), quantity: 1 }],
    subscription_data: {
      trial_period_days: 14,
      description: `${clinic.name} — DGTL location`,
      metadata: { clinic_id: String(clinic.clinic_id) },
    },
    metadata: { clinic_id: String(clinic.clinic_id) },
    success_url: `${origin}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/dashboard?checkout=cancelled`,
    billing_address_collection: "auto",
    customer_update: { address: "auto", name: "auto" },
    allow_promotion_codes: true,
    payment_method_collection: "always",
    integration_identifier: randomIntegrationId(),
  });

  if (!checkout.url) return fail(502, "Stripe did not return a checkout link.");
  return { status: 200, body: { url: checkout.url } };
}

export async function handlePortal(env: Env, req: RequestContext): Promise<ApiResult> {
  const owned = await ownedClinic(env, header(req.headers, "authorization"), String(req.body.clinicId || ""));
  if ("error" in owned && owned.error) return owned.error;
  const clinic = (owned as { clinic: Record<string, unknown> }).clinic;
  if (!clinic.stripe_customer_id) return fail(400, "Start the free trial before managing billing.");

  const stripe = stripeClient(env);
  const portal = await stripe.billingPortal.sessions.create({
    customer: String(clinic.stripe_customer_id),
    configuration: await portalConfigurationId(stripe),
    return_url: `${requestOrigin(req.headers)}/dashboard`,
  });
  return { status: 200, body: { url: portal.url } };
}

export async function handleConfirm(env: Env, req: RequestContext): Promise<ApiResult> {
  const owned = await ownedClinic(env, header(req.headers, "authorization"));
  if ("error" in owned && owned.error) return owned.error;
  const clinic = (owned as { clinic: Record<string, unknown> }).clinic;
  const sessionId = String(req.body.sessionId || "");
  if (!sessionId.startsWith("cs_")) return fail(400, "Missing checkout session.");

  const stripe = stripeClient(env);
  const checkout = await stripe.checkout.sessions.retrieve(sessionId);
  const customerId = idOf(checkout.customer);
  if (!customerId || customerId !== clinic.stripe_customer_id) {
    return fail(403, "That checkout does not belong to this practice.");
  }
  const subscriptionId = idOf(checkout.subscription);
  if (!subscriptionId) return fail(409, "Stripe has not created the subscription yet. Wait a moment and refresh.");
  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  await syncSubscription(env, subscription, null);
  return {
    status: 200,
    body: { status: subscription.status, trialEndsAt: subscription.trial_end },
  };
}

export async function handleWebhook(env: Env, req: RequestContext): Promise<ApiResult> {
  const stripe = stripeClient(env);
  const signature = header(req.headers, "stripe-signature");
  if (!env.stripeWebhookSecret) return fail(500, "STRIPE_WEBHOOK_SECRET is not set");
  if (!req.rawBody) return fail(400, "Missing webhook body");

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.rawBody, signature, env.stripeWebhookSecret);
  } catch {
    return fail(400, "Invalid Stripe signature");
  }

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode !== "subscription") break;
      if (session.payment_status === "unpaid") break;
      const subscriptionId = idOf(session.subscription);
      if (subscriptionId) await syncSubscription(env, await stripe.subscriptions.retrieve(subscriptionId));
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      await syncSubscription(env, event.data.object as Stripe.Subscription);
      break;
    }
    case "invoice.paid": {
      const invoice = event.data.object as Stripe.Invoice;
      const subscriptionId = subscriptionIdFromInvoice(invoice);
      if (subscriptionId) await syncSubscription(env, await stripe.subscriptions.retrieve(subscriptionId), "");
      break;
    }
    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      const subscriptionId = subscriptionIdFromInvoice(invoice);
      if (subscriptionId) {
        await syncSubscription(
          env,
          await stripe.subscriptions.retrieve(subscriptionId),
          "A payment failed. Update the card in billing.",
        );
      }
      break;
    }
    case "charge.dispute.created": {
      const dispute = event.data.object as Stripe.Dispute;
      const customerId = await customerIdFromCharge(stripe, idOf(dispute.charge));
      if (customerId) await syncCustomerAlert(env, customerId, "A card dispute was opened. Review it in Stripe.");
      break;
    }
    case "charge.refunded": {
      const charge = event.data.object as Stripe.Charge;
      const customerId = idOf(charge.customer);
      if (customerId) await syncCustomerAlert(env, customerId, "A charge was refunded.");
      break;
    }
    case "radar.early_fraud_warning.created": {
      const warning = event.data.object as Stripe.Radar.EarlyFraudWarning;
      const customerId = await customerIdFromCharge(stripe, idOf(warning.charge));
      if (customerId) await syncCustomerAlert(env, customerId, "Stripe Radar sent an early fraud warning.");
      break;
    }
    default:
      break;
  }

  return { status: 200, body: { received: true } };
}

export async function handleScrape(env: Env, req: RequestContext): Promise<ApiResult> {
  const session = await requireUser(env, header(req.headers, "authorization"));
  if (!session) return fail(401, "Please log in again.");
  const allowed = await allowRate(env, `scrape:${session.user.id}`, 8, 60 * 60);
  if (!allowed) return fail(429, "Too many website reads. Try again in an hour.");
  const url = String(req.body.url || "");
  try {
    const draft = await scrapePractice(url);
    return { status: 200, body: { draft } };
  } catch (error) {
    return fail(400, error instanceof Error ? error.message : "Could not read that website.");
  }
}

export async function handlePreviewChat(env: Env, req: RequestContext): Promise<ApiResult> {
  const session = await requireUser(env, header(req.headers, "authorization"));
  if (!session) return fail(401, "Please log in again.");
  const message = String(req.body.message || "").trim().slice(0, 500);
  if (!message) return fail(400, "Type a question to preview.");
  const { data, error } = await session.db.from("clinics").select("*").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error || !data) return fail(404, "No practice found.");
  const clinic = data as Record<string, unknown>;
  const answer = answerFromKnowledge({
    name: String(clinic.name || ""),
    phone: String(clinic.phone || ""),
    address: String(clinic.address || ""),
    hours: String(clinic.office_hours || ""),
    services: Array.isArray(clinic.services_offered) ? clinic.services_offered.map(String) : [],
    insurance: Array.isArray(clinic.insurance_accepted) ? clinic.insurance_accepted.map(String) : [],
    directions: String(clinic.directions || ""),
    bookingNote: String(clinic.booking_note || ""),
    about: String(clinic.about || ""),
    emergency: String(clinic.emergency_instructions || ""),
    profile: clinic.profile && typeof clinic.profile === "object" ? clinic.profile as Knowledge["profile"] : null,
  }, message);
  return { status: 200, body: { reply: answer.text, preview: true } };
}

export async function handleInstallCheck(env: Env, req: RequestContext): Promise<ApiResult> {
  const session = await requireUser(env, header(req.headers, "authorization"));
  if (!session) return fail(401, "Please log in again.");
  const { data, error } = await session.db.from("clinics").select("clinic_id, website_url").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error || !data) return fail(404, "No practice found.");
  const clinic = data as { clinic_id: string; website_url: string | null };
  if (!clinic.website_url) return fail(400, "Add your website first.");
  try {
    if (!(await allowRate(env, `install-check:${session.user.id}`, 12, 3600))) return fail(429, "Please try again later.");
    const html = await fetchPublicHtml(clinic.website_url);
    const found = html.includes(clinic.clinic_id) && html.includes("widget.js");
    return { status: 200, body: { installed: found } };
  } catch {
    return fail(400, "Could not read that website.");
  }
}

function originAllowed(loaded: Record<string, unknown>, origin: string): boolean {
  const profile = loaded.profile as { widget?: { allowedDomains?: string } } | null;
  const raw = profile?.widget?.allowedDomains || "";
  const allowed = raw.split(",").map((item) => item.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "")).filter(Boolean);
  if (allowed.length === 0) return true;
  let host = "";
  try {
    host = new URL(origin).hostname.toLowerCase();
  } catch {
    return false;
  }
  return allowed.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

export async function handleWidgetHeader(env: Env, req: RequestContext): Promise<ApiResult> {
  const clinicId = String(req.body.clinicId || "").slice(0, 80);
  if (!clinicId) return fail(400, "Missing clinic.");
  const data = await rpc(env, "get_widget_header", { p_clinic_id: clinicId });
  if (!data) return fail(404, "This office's assistant is not active.");
  return { status: 200, body: { header: data } };
}

export async function handleWidgetChat(env: Env, req: RequestContext): Promise<ApiResult> {
  const clinicId = String(req.body.clinicId || "").slice(0, 80);
  const message = String(req.body.message || "").trim().slice(0, 500);
  const sessionId = String(req.body.sessionId || "").slice(0, 80);
  if (!clinicId || !message) return fail(400, "Message and clinic are required.");

  const loaded = await rpc(env, "load_widget_knowledge", {
    p_secret: env.billingSecret,
    p_clinic_id: clinicId,
  });
  if (!loaded) return fail(404, "This office's assistant is not active.");
  if (!originAllowed(loaded as Record<string, unknown>, header(req.headers, "origin") || header(req.headers, "referer"))) {
    return fail(403, "This chat is not allowed on this website.");
  }
  const allowed = await allowRate(env, `chat:${clinicId}`, 40, 60);
  if (!allowed) return fail(429, "This chat is busy. Please call the office.");

  const answer = answerFromKnowledge(asKnowledge(loaded as Record<string, unknown>), message);
  // Retain turn counts without persisting visitor or generated response text.
  await rpc(env, "record_widget_turn", {
    p_secret: env.billingSecret,
    p_clinic_id: clinicId,
    p_session_id: sessionId,
    p_message: "[Office FAQ inquiry]",
    p_response: "[Office FAQ response]",
  });

  return {
    status: 200,
    body: {
      reply: answer.text,
      showLead: answer.showLead,
    },
  };
}

const CONTACT = /@|\d{3}[\s.-]?\d{3}[\s.-]?\d{4}|\(\d{3}\)/;

// Old widgets may still send a free-text reason. Keep only one of these
// fixed administrative purposes, never the original text.
function callbackPurpose(value: string): string {
  switch (value.toLowerCase()) {
    case "new patient":
    case "new patient inquiry": return "New patient inquiry";
    case "insurance":
    case "insurance question": return "Insurance question";
    case "office information": return "Office information";
    default: return "General callback request";
  }
}

export async function handleWidgetLead(env: Env, req: RequestContext): Promise<ApiResult> {
  const clinicId = String(req.body.clinicId || "").slice(0, 80);
  const name = String(req.body.name || "").trim().slice(0, 80);
  const contact = String(req.body.contact || "").trim().slice(0, 160);
  const requestedPurpose = String(req.body.reason || "").trim();
  const purpose = callbackPurpose(requestedPurpose);
  const sessionId = String(req.body.sessionId || "").slice(0, 80);
  if (!clinicId || !name || !contact || !requestedPurpose) return fail(400, "Name, contact, and a callback purpose are required.");
  if (!CONTACT.test(contact)) return fail(400, "Enter an email address or phone number.");

  const lead = (await rpc(env, "record_visitor_lead", {
    p_secret: env.billingSecret,
    p_clinic_id: clinicId,
    p_name: name,
    p_contact: contact,
    p_reason: purpose,
    p_session_id: sessionId,
  })) as { id: string; notifyEmail: string; practiceName: string; extraEmails?: string } | null;

  if (!lead?.id) return fail(404, "This office's assistant is not active.");

  const emailed = await deliverLeadEmail(env, lead);
  return { status: 200, body: { ok: true, email: emailed } };
}

export async function handleSetupNudges(env: Env, req: RequestContext): Promise<ApiResult> {
  const provided = header(req.headers, "authorization").replace(/^Bearer\s+/i, "");
  if (!env.cronSecret || provided !== env.cronSecret) return fail(401, "Unauthorized.");
  const rows = (await rpc(env, "clinics_for_setup_nudges", { p_secret: env.billingSecret })) as {
    clinicId: string; name: string; email: string; token: string; sent: number; lastSent: string | null;
  }[];
  let sentCount = 0;
  for (const row of rows || []) {
    if (row.sent >= 3) continue;
    if (row.lastSent && Date.now() - new Date(row.lastSent).getTime() < 20 * 60 * 60 * 1000) continue;
    const sent = await sendSetupReminder(env, {
      to: row.email,
      practiceName: row.name,
      missing: ["Finish the required office details so the chat can go live."],
      clinicId: row.clinicId,
      token: row.token,
    });
    if (!sent.ok) continue;
    await rpc(env, "record_setup_nudge", { p_secret: env.billingSecret, p_clinic_id: row.clinicId, p_kind: `reminder-${row.sent + 1}` });
    sentCount += 1;
  }
  return { status: 200, body: { sent: sentCount } };
}

export async function handleUnsubscribeNudges(env: Env, req: RequestContext): Promise<ApiResult> {
  const clinicId = String(req.body.clinicId || "");
  const token = String(req.body.token || "");
  await rpc(env, "unsubscribe_setup_nudges", { p_clinic_id: clinicId, p_token: token });
  return { status: 200, body: { ok: true } };
}

export async function handleSetupReminder(env: Env, req: RequestContext): Promise<ApiResult> {
  const session = await requireUser(env, header(req.headers, "authorization"));
  if (!session) return fail(401, "Please log in again.");
  if (!(await allowRate(env, `setup-reminder:${session.user.id}`, 3, 3600))) return fail(429, "Please try again later.");
  const { data, error } = await session.db.from("clinics").select("*").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error || !data) return fail(404, "No practice found.");
  const clinic = data as { name: string; email: string; phone: string; address: string; office_hours: string; services_offered: string[] | null };
  const missing = officeIssues({
    name: clinic.name,
    phone: clinic.phone,
    address: clinic.address,
    hours: clinic.office_hours,
    services: clinic.services_offered || [],
  }).map((issue) => issue.message);
  const sent = await sendSetupReminder(env, { to: clinic.email, practiceName: clinic.name, missing });
  return { status: 200, body: { email: sent.ok ? "sent" : "failed" } };
}

async function deliverLeadEmail(
  env: Env,
  lead: { id: string; notifyEmail: string; extraEmails?: string },
): Promise<string> {
  const recipients = [...new Set([lead.notifyEmail, ...(lead.extraEmails || "").split(",")].map((item) => item.trim()).filter(Boolean))];
  if (env.resendApiKey) {
    let failed = recipients.length ? "" : "Practice email is missing";
    for (const to of recipients) {
      const sent = await sendLeadEmail(env, { to, leadId: lead.id });
      if (!sent.ok) failed = sent.error || "failed";
    }
    await rpc(env, "mark_lead_email", {
      p_secret: env.billingSecret,
      p_lead_id: lead.id,
      p_status: failed ? "failed" : "sent",
      p_error: failed,
    });
    return failed ? "failed" : "sent";
  }

  try {
    const response = await fetch(`${env.supabaseUrl}/functions/v1/notify-lead`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: env.supabaseAnonKey,
        Authorization: `Bearer ${env.supabaseAnonKey}`,
      },
      body: JSON.stringify({ leadId: lead.id }),
    });
    if (response.ok) {
      // A skipped or ambiguous fallback response is not a successful send.
      const result = await response.json().catch(() => null);
      return result?.ok === true && result?.skipped !== true ? "sent" : "skipped";
    }
    await rpc(env, "mark_lead_email", {
      p_secret: env.billingSecret,
      p_lead_id: lead.id,
      p_status: "failed",
      p_error: `notify-lead ${response.status}`,
    });
    return "failed";
  } catch {
    await rpc(env, "mark_lead_email", {
      p_secret: env.billingSecret,
      p_lead_id: lead.id,
      p_status: "skipped",
      p_error: "Notification transport failed",
    });
    return "skipped";
  }
}

export async function handleAsk(env: Env, req: RequestContext): Promise<ApiResult> {
  const message = String(req.body.message || "").trim().slice(0, 500);
  if (!message) return fail(400, "Type a question.");
  const answer = answerEducation(message);
  return {
    status: 200,
    body: {
      reply: answer.text,
      redactUser: answer.redactUser,
    },
  };
}

export const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, stripe-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
