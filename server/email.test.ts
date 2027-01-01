import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { sendLeadEmail } from "./email.ts";
import type { Env } from "./env.js";
import { callbackNotification, isDGTLCallbackFrom, callbackIdempotencyKey } from "../supabase/functions/_shared/callback-notification.ts";

const env = { resendApiKey: "mock-key", resendFrom: "DGTL Dental <hello@dgtldental.com>" } as Env;

test("callback notification includes only the intended practice recipient and dashboard link", async () => {
  let payload: Record<string, unknown> = {};
  const oldFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async (_url, init) => {
      payload = JSON.parse(String(init?.body));
      return new Response(null, { status: 200 });
    }) as typeof fetch;
    const input = { to: "practice@example.com", leadId: "synthetic-lead", visitorName: "Synthetic Visitor", contact: "synthetic-visitor@example.com", reason: "synthetic private reason" };
    assert.deepEqual(await sendLeadEmail(env, input), { ok: true });
    assert.deepEqual(payload, { from: env.resendFrom, to: [input.to], ...callbackNotification });
    assert.match(String(payload.html), /https:\/\/www\.dgtldental\.com\/dashboard/);
    assert.doesNotMatch(JSON.stringify(payload), /Synthetic Visitor|synthetic-visitor|synthetic private reason/);
  } finally { globalThis.fetch = oldFetch; }
});

test("provider failures are recorded without provider response body", async () => {
  const oldFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () => new Response("synthetic sensitive detail", { status: 403 })) as typeof fetch;
    assert.deepEqual(await sendLeadEmail(env, { to: "practice@example.com", leadId: "synthetic-lead" }), { ok: false, error: "Email provider returned 403" });
    globalThis.fetch = (async () => { throw new Error("synthetic sensitive detail"); }) as typeof fetch;
    assert.deepEqual(await sendLeadEmail(env, { to: "practice@example.com", leadId: "synthetic-lead" }), { ok: false, error: "Email provider request failed" });
  } finally { globalThis.fetch = oldFetch; }
});

test("edge fallback uses the same notification and only selects routing/status fields", () => {
  const source = readFileSync(new URL("../supabase/functions/notify-lead/index.ts", import.meta.url), "utf8");
  assert.match(source, /\.select\("id, clinic_id, email_status, created_at"\)/);
  assert.match(source, /\.select\("email"\)/);
  assert.match(source, /\.\.\.callbackNotification/);
  assert.doesNotMatch(source, /lead\.visitor_name|lead\.contact|lead\.reason|emailResponse\.text\(/);
});

test("server handler no longer passes visitor content to notification transport", () => {
  const source = readFileSync(new URL("./handlers.ts", import.meta.url), "utf8");
  assert.match(source, /deliverLeadEmail\(env, lead\)/);
  assert.match(source, /sendLeadEmail\(env, \{ to, leadId: lead\.id \}\)/);
});

test("callback transport refuses other From identities and empty recipients without network", async () => {
  const oldFetch = globalThis.fetch;
  let calls = 0;
  try {
    globalThis.fetch = (async () => { calls++; return new Response(null, { status: 200 }); }) as typeof fetch;
    for (const from of ["", "DGTL Dental <noreply@goodbusinesshq.com>", "hello@outreach.dgtldental.com", "brian@outreach.healthinspectionleads.com"]) {
      assert.equal(isDGTLCallbackFrom(from), false);
      assert.deepEqual(await sendLeadEmail({ ...env, resendFrom: from }, { to: "practice@example.com", leadId: "synthetic-lead" }), { ok: false, error: "DGTL callback sender is not configured" });
    }
    assert.equal(isDGTLCallbackFrom("hello@dgtldental.com"), true);
    assert.equal(isDGTLCallbackFrom(env.resendFrom), true);
    assert.deepEqual(await sendLeadEmail(env, { to: "", leadId: "synthetic-lead" }), { ok: false, error: "Practice email is missing" });
    assert.equal(calls, 0);
  } finally { globalThis.fetch = oldFetch; }
});

test("same saved callback and recipient always uses one opaque provider idempotency key", async () => {
  const oldFetch = globalThis.fetch;
  const keys: string[] = [];
  try {
    globalThis.fetch = (async (_url, init) => {
      keys.push(new Headers(init?.headers).get("Idempotency-Key") || "");
      return new Response(null, { status: 200 });
    }) as typeof fetch;
    const one = { leadId: "synthetic-lead", to: "practice@example.com" };
    for (const input of [one, {...one, to: " practice@example.com "}, {...one, leadId: "second-lead"}, {...one, to: "other@example.com"}]) {
      assert.equal((await sendLeadEmail(env, input)).ok, true);
    }
    assert.equal(keys[0], await callbackIdempotencyKey(one.leadId, one.to));
    assert.equal(keys[0], keys[1]);
    assert.notEqual(keys[0], keys[2]);
    assert.notEqual(keys[0], keys[3]);
    assert.match(keys[0], /^dgtl-callback\/[a-f0-9]{64}$/);
    assert.doesNotMatch(keys.join(" "), /synthetic-lead|practice@example\.com|other@example\.com/);
    assert.deepEqual(await sendLeadEmail(env, { to: one.to, leadId: "" }), {ok:false,error:"Callback notification route is missing"});
    assert.equal(keys.length, 4);
  } finally { globalThis.fetch = oldFetch; }
});
