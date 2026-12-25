import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkoutOutcome, checkoutResumeRequested } from "../src/lib/checkout-recovery.ts";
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
  for (const event of ["checkout_confirmed", "checkout_confirm_failed", "checkout_confirm_missing"]) assert.ok(confirmation.includes('trackSignupFunnel("' + event + '")'));
  assert.match(signup, /trackSignupFunnel\("signup_checkout_redirect"\);\s*window\.location\.href = checkout\.url/);
  assert.match(confirmation, /trackSignupFunnel\("checkout_confirmed"\);\s*window\.location\.href = "\/onboarding"/);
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
