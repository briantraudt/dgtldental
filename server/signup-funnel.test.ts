import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkoutOutcome, checkoutResumeRequested, checkoutConfirmationReady } from "../src/lib/checkout-recovery.ts";
import { buildSignupFunnelEvent, recordSignupFunnelEvent, type SignupFunnelEvent } from "../src/lib/signup-funnel.ts";

const ids = { visitorId: "ec1a6fe0-0fbe-4f29-b57c-2dad8a4bd897", sessionId: "5d89bd90-071d-4582-8af0-47bec1a18d48" };

test("event payload has only stage, fixed route and pseudonymous analytics IDs", () => {
  assert.deepEqual(buildSignupFunnelEvent("signup_checkout_redirect", { ...ids, email: "private@example.com" } as typeof ids), {
    event_type: "signup_checkout_redirect", event_data: {}, page_path: "/signup",
    visitor_id: ids.visitorId, session_id: ids.sessionId,
  });
  assert.equal(buildSignupFunnelEvent("checkout_confirmed", ids)?.page_path, "/billing/success");
});
test("unknown stage and arbitrary storage values are dropped", () => {
  assert.equal(buildSignupFunnelEvent("patient free text" as SignupFunnelEvent, ids), null);
  assert.equal(buildSignupFunnelEvent("__proto__" as SignupFunnelEvent, ids), null);
  assert.equal(buildSignupFunnelEvent("signup_view", { ...ids, visitorId: "private@example.com" }), null);
});
test("records one fixed event, and skips invalid ID without writing", async () => {
  const rows: unknown[] = [];
  const insert = async (row: unknown) => { rows.push(row); };
  await recordSignupFunnelEvent("signup_submit", ids, insert);
  await recordSignupFunnelEvent("signup_view", { ...ids, sessionId: "raw-token" }, insert);
  assert.deepEqual(rows, [buildSignupFunnelEvent("signup_submit", ids)]);
});
test("provider rejection, synchronous throw and hung tracking are nonfatal", async () => {
  await recordSignupFunnelEvent("signup_view", ids, async () => { throw new Error("provider failure"); });
  await recordSignupFunnelEvent("signup_view", ids, () => { throw new Error("sync failure"); });
  const start = Date.now();
  await recordSignupFunnelEvent("signup_view", ids, () => new Promise(() => {}), 10);
  assert.ok(Date.now() - start < 1000);
});
test("signup and confirmation record stages without sending form, checkout URL, or raw errors to analytics", () => {
  const signup = readFileSync(new URL("../src/pages/Signup.tsx", import.meta.url), "utf8");
  const confirmation = readFileSync(new URL("../src/pages/BillingSuccess.tsx", import.meta.url), "utf8");
  for (const event of ["signup_view", "signup_submit", "signup_registration_created", "signup_checkout_started", "signup_checkout_redirect"]) assert.ok(signup.includes('trackSignupFunnel("' + event + '")'));
  for (const event of ["checkout_confirmed", "checkout_confirm_failed", "checkout_confirm_missing", "checkout_confirm_unready"]) assert.ok(confirmation.includes('trackSignupFunnel("' + event + '")'));
  assert.match(signup, /trackSignupFunnel\("signup_checkout_redirect"\);\s*window\.location\.href = checkout\.url/);
  assert.match(confirmation, /trackSignupFunnel\("checkout_confirmed"\);\s*if \(current\) window\.location\.href = "\/onboarding"/);
  assert.doesNotMatch(signup + confirmation, /trackSignupFunnel\([^\n]*(?:form\.|sessionId|checkout\.url|err\.message)/);
});

test("checkout response cases route explicitly without falsely starting a trial", () => {
  assert.deepEqual(checkoutOutcome({ url: "https://checkout.example.com/test" }), { kind: "redirect", url: "https://checkout.example.com/test" });
  assert.deepEqual(checkoutOutcome({ alreadyActive: true }), { kind: "active" });
  assert.deepEqual(checkoutOutcome({ needsBilling: true }), { kind: "billing" });
  assert.deepEqual(checkoutOutcome({ comingSoon: true }), { kind: "unavailable" });
  assert.deepEqual(checkoutOutcome({}), { kind: "missing" });
  assert.deepEqual(checkoutOutcome({ url: " " }), { kind: "missing" });
  assert.deepEqual(checkoutOutcome({ comingSoon: true, url: "https://checkout.example.com/test" }), { kind: "unavailable" });
});
test("only explicit cancellation or resume markers select billing", () => {
  assert.equal(checkoutResumeRequested("cancelled"), true);
  assert.equal(checkoutResumeRequested("resume"), true);
  assert.equal(checkoutResumeRequested("success"), false);
  assert.equal(checkoutResumeRequested(null), false);
});
test("retry recovery uses owned account, prevents duplicate registration, and keeps current checkout contract", () => {
  const signup = readFileSync(new URL("../src/pages/Signup.tsx", import.meta.url), "utf8");
  const dashboard = readFileSync(new URL("../src/pages/Dashboard.tsx", import.meta.url), "utf8");
  const account = readFileSync(new URL("../src/lib/account.ts", import.meta.url), "utf8");
  assert.match(signup, /if \(busy \|\| recovery\) return/);
  assert.match(signup, /setRecovery\("login"\)/);
  assert.match(signup, /setRecovery\("dashboard"\)/);
  assert.match(signup, /disabled=\{busy \|\| recovery !== null\}/);
  assert.match(signup, /case "missing":[\s\S]*throw new Error/);
  assert.match(signup, /Continue checkout from your dashboard/);
  assert.match(dashboard, /resumeCheckout \? "billing" : "leads"/);
  assert.match(dashboard, /if \(resumeCheckout\) setTab\("billing"\)/);
  assert.match(dashboard, /result.kind === "active"[\s\S]*setBusy\(false\);[\s\S]*throw new Error\("Checkout could not open/);
  assert.match(dashboard, /await trackSignupFunnel\("checkout_retry_redirect"\);\s*window.location.href = result.url/);
  assert.match(account, /row\?\.subscription_status === "incomplete"\) return "\/dashboard\?checkout=resume"/);
  assert.equal(buildSignupFunnelEvent("checkout_retry_started", ids)?.page_path, "/dashboard");
});

test("checkout confirmation requires an explicit trialing or active subscription status", () => {
  for (const status of ["trialing", "active"]) assert.equal(checkoutConfirmationReady({ status }), true);
  for (const status of ["incomplete", "incomplete_expired", "past_due", "unpaid", "paused", "canceled", "paid", "succeeded", "", null, undefined, true]) {
    assert.equal(checkoutConfirmationReady({ status }), false);
  }
  for (const response of [null, undefined, "", "active", true, 200, {}, [], { ok: true }]) assert.equal(checkoutConfirmationReady(response), false);
  assert.equal(buildSignupFunnelEvent("checkout_confirm_unready", ids)?.event_data && Object.keys(buildSignupFunnelEvent("checkout_confirm_unready", ids)!.event_data).length, 0);
});

test("billing return effect advances only when confirmed, otherwise preserves a recovery route", async () => {
  const source = readFileSync(new URL("../src/pages/BillingSuccess.tsx", import.meta.url), "utf8");
  const start = source.indexOf("  useEffect(() => {");
  const end = source.indexOf("\n  return (", start);
  assert.ok(start >= 0 && end > start);
  const effect = source.slice(start, end);
  const execute = new Function("useEffect", "params", "api", "trackSignupFunnel", "setMessage", "checkoutConfirmationReady", "window", effect);
  for (const scenario of [
    { id: "cs_synthetic", result: { status: "trialing" }, expected: "checkout_confirmed", href: "/onboarding" },
    { id: "cs_synthetic", result: { status: "active" }, expected: "checkout_confirmed", href: "/onboarding" },
    { id: "cs_synthetic", result: { status: "past_due" }, expected: "checkout_confirm_unready", href: "" },
    { id: "cs_synthetic", result: { status: "incomplete" }, expected: "checkout_confirm_unready", href: "" },
    { id: "cs_synthetic", result: {}, expected: "checkout_confirm_unready", href: "" },
    { id: "cs_synthetic", error: true, expected: "checkout_confirm_failed", href: "" },
    { id: null, expected: "checkout_confirm_missing", href: "" },
    { id: "cs_synthetic", result: { status: "active" }, unmount: true, expected: null, href: "" },
  ]) {
    const events: unknown[] = [];
    const messages: string[] = [];
    const window = { location: { href: "" } };
    let calls = 0;
    let cleanup: (() => void) | undefined;
    execute((fn: () => (() => void) | undefined) => { cleanup = fn(); }, { get: () => scenario.id },
      async (path: string, body: unknown) => {
        calls++;
        assert.equal(path, "/api/billing/confirm");
        assert.deepEqual(body, { sessionId: scenario.id });
        if (scenario.error) throw new Error("SYNTHETIC_PRIVATE_ERROR");
        return scenario.result;
      },
      async (...args: unknown[]) => { events.push(args); },
      (m: string) => messages.push(m), checkoutConfirmationReady, window);
    if (scenario.unmount) cleanup?.();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual(events, scenario.expected ? [[scenario.expected]] : []);
    assert.equal(window.location.href, scenario.href);
    assert.equal(calls, scenario.id ? 1 : 0);
    assert.doesNotMatch(messages.join(" "), /SYNTHETIC_PRIVATE_ERROR/);
  }
  assert.match(source, /to="\/dashboard\?checkout=resume"/);
  assert.match(source, /role="status"/);
});

test("billing confirmation isolates synthetic practice ownership and reports the actual subscription state", async () => {
  // Execute the exact production handler and owner lookup with synthetic tenant rows.
  // No Stripe, Supabase, or provider network traffic.
  const source = readFileSync(new URL("./handlers.ts", import.meta.url), "utf8");
  const own = source.slice(source.indexOf("async function ownedClinic("), source.indexOf("export async function handleCheckout("))
    .replace("(env: Env, authorization: string | undefined, clinicId?: string)", "(env, authorization, clinicId)")
    .replace(" as Record<string, unknown>", "");
  const confirm = source.slice(source.indexOf("export async function handleConfirm("), source.indexOf("export async function handleWebhook("))
    .replace("export async function", "async function")
    .replace("(env: Env, req: RequestContext): Promise<ApiResult>", "(env, req)")
    .replace(" as { clinic: Record<string, unknown> }", "");
  const rows = [
    { user_id: "tenant-a", clinic_id: "office-a", stripe_customer_id: "cus_a" },
    { user_id: "tenant-b", clinic_id: "office-b", stripe_customer_id: "cus_b" },
  ];
  for (const scenario of [
    { user: "tenant-a", customer: "cus_a", status: "trialing", expected: 200, ready: true },
    { user: "tenant-a", customer: "cus_a", status: "active", expected: 200, ready: true },
    { user: "tenant-a", customer: "cus_a", status: "incomplete", expected: 200, ready: false },
    { user: "tenant-a", customer: "cus_b", status: "active", expected: 403, ready: false },
    { user: "tenant-b", customer: "cus_a", status: "active", expected: 403, ready: false },
    { user: "unknown", customer: "cus_a", status: "active", expected: 401, ready: false },
    { user: "tenant-a", customer: "cus_a", status: "active", noSubscription: true, expected: 409, ready: false },
  ]) {
    const filters: [string, unknown][] = [];
    const synced: unknown[] = [];
    let retrieved = 0;
    let subscriptionReads = 0;
    const db = { from(name: string) {
      assert.equal(name, "clinics");
      const builder = {
        select() { return builder; },
        eq(key: string, value: unknown) { filters.push([key, value]); return builder; },
        order() { return builder; },
        limit() { return builder; },
        async maybeSingle() { return { data: rows.find(row => filters.every(([k, v]) => row[k as keyof typeof row] === v)) ?? null, error: null }; },
      };
      return builder;
    } };
    const stripe = {
      checkout: { sessions: { async retrieve(id: string) {
        retrieved++;
        assert.equal(id, "cs_synthetic");
        return { customer: scenario.customer, subscription: scenario.noSubscription ? null : "sub_synthetic" };
      } } },
      subscriptions: { async retrieve(id: string) { subscriptionReads++; assert.equal(id, "sub_synthetic"); return { status: scenario.status, trial_end: 123 }; } },
    };
    const run = new Function("requireUser", "fail", "header", "stripeClient", "idOf", "syncSubscription", own + confirm + "\nreturn handleConfirm;")(
      async () => scenario.user === "unknown" ? null : { user: { id: scenario.user }, db },
      (status: number, error: string) => ({ status, body: { error } }),
      () => "Bearer synthetic", () => stripe, (id: unknown) => id,
      async (_env: unknown, sub: unknown) => synced.push(sub),
    );
    const result = await run({}, { body: { sessionId: "cs_synthetic" }, headers: {} });
    assert.equal(result.status, scenario.expected);
    assert.equal(checkoutConfirmationReady(result.body), scenario.ready);
    assert.equal(retrieved, scenario.expected === 401 ? 0 : 1);
    assert.equal(subscriptionReads, scenario.expected === 200 ? 1 : 0);
    assert.equal(synced.length, scenario.expected === 200 ? 1 : 0);
    assert.deepEqual(filters, scenario.expected === 401 ? [] : [["user_id", scenario.user]]);
  }
});
