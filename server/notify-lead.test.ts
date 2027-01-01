// Execute the exact edge handler with synthetic rows and injected transport.
// This is a Node mock integration, not a deployed Deno/Resend/tenant test.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { callbackNotification, isDGTLCallbackFrom, callbackIdempotencyKey } from "../supabase/functions/_shared/callback-notification.ts";

const raw = readFileSync(new URL("../supabase/functions/notify-lead/index.ts", import.meta.url), "utf8");
const body = raw.replace(/^import .*;\r?\n/gm, "");
assert.ok(!body.includes('from "https://'), "unexpected remote import");

function fixture(options: { status?: string; age?: number; missingClinic?: boolean; httpStatus?: number; throwTransport?: boolean; noLead?: boolean; from?: string; throwDb?: boolean } = {}) {
  const lead = { id: "synthetic-lead", clinic_id: "synthetic-clinic", email_status: options.status ?? "pending",
    created_at: new Date(Date.now() - (options.age ?? 0)).toISOString(),
    visitor_name: "SYNTHETIC_VISITOR", contact: "SYNTHETIC_CONTACT", reason: "SYNTHETIC_REASON" };
  const selects: { table: string; fields: string; filters: Record<string, unknown> }[] = [];
  const updates: { table: string; value: Record<string, unknown>; filters: Record<string, unknown> }[] = [];
  const payloads: Record<string, unknown>[] = [];
  const keys: string[] = [];
  const client = { from(table: string) {
    let update: { table: string; value: Record<string, unknown>; filters: Record<string, unknown> } | undefined;
    const filters: Record<string, unknown> = {};
    let fields = "";
    const builder = {
      select(value: string) { fields = value; return builder; },
      eq(key: string, value: unknown) { filters[key] = value; return builder; },
      maybeSingle: async () => {
        selects.push({table, fields, filters: {...filters}});
        if (options.throwDb) throw new Error("SYNTHETIC_PRIVATE_DB_DETAIL");
        return table === "visitor_leads" ? {data: options.noLead ? null : lead, error: null}
          : {data: options.missingClinic ? null : { email: "practice@example.com" }, error: null};
      },
      update(value: Record<string, unknown>) { update = {table, value, filters}; updates.push(update); return builder; }
    };
    return builder;
  }};
  let handler: ((req: Request) => Promise<Response>) | undefined;
  const injectedFetch = async (_url: string, init: RequestInit) => {
    payloads.push(JSON.parse(String(init.body)));
    keys.push(new Headers(init.headers).get("Idempotency-Key") || "");
    if (options.throwTransport) throw new Error("SYNTHETIC_PRIVATE_TRANSPORT_DETAIL");
    return new Response(options.httpStatus && options.httpStatus >= 400 ? "SYNTHETIC_PRIVATE_PROVIDER_DETAIL" : null, {status: options.httpStatus ?? 200});
  };
  new Function("serve", "createClient", "callbackNotification", "isDGTLCallbackFrom", "callbackIdempotencyKey", "Deno", "fetch", body)(
    (fn: (req: Request) => Promise<Response>) => { handler = fn; }, () => client,
    callbackNotification, isDGTLCallbackFrom, callbackIdempotencyKey, {env: {get: (name: string) => name === "RESEND_FROM" ? (options.from ?? "DGTL Dental <hello@dgtldental.com>") : "synthetic-value"}}, injectedFetch);
  assert.ok(handler);
  const request = (extra: Record<string, unknown> = {}) => handler!(new Request("https://example.com/synthetic", {method:"POST", body:JSON.stringify({leadId:lead.id, ...extra})}));
  return {request, selects, updates, payloads, keys};
}

test("edge callback success sends dashboard-only copy and marks exact synthetic lead sent", async () => {
  const f = fixture();
  assert.equal((await f.request()).status, 200);
  assert.deepEqual(f.payloads[0].to, ["practice@example.com"]);
  assert.equal(f.payloads[0].from, "DGTL Dental <hello@dgtldental.com>");
  assert.equal(f.payloads[0].subject, callbackNotification.subject);
  assert.equal(f.payloads[0].html, callbackNotification.html);
  assert.doesNotMatch(JSON.stringify(f.payloads), /SYNTHETIC_VISITOR|SYNTHETIC_CONTACT|SYNTHETIC_REASON/);
  assert.deepEqual(f.selects.map(s=>[s.table,s.fields]), [["visitor_leads","id, clinic_id, email_status, created_at"],["clinics","email"]]);
  assert.deepEqual(f.selects[1].filters,{clinic_id:"synthetic-clinic"});
  assert.deepEqual(f.updates[0],{table:"visitor_leads",value:{email_status:"sent",email_error:null},filters:{id:"synthetic-lead"}});
});
test("already-processed callback is skipped without provider call", async () => {
  const f=fixture({status:"sent"}); assert.deepEqual(await (await f.request()).json(),{ok:true,skipped:true});
  assert.equal(f.payloads.length,0);assert.equal(f.updates.length,0);
});
test("stale callback never sends", async () => {
  const f=fixture({age:16*60*1000});assert.equal((await f.request()).status,500);assert.equal(f.payloads.length,0);
  assert.equal(f.updates[0].filters.email_status,"pending");
});
test("missing practice email never sends", async () => {
  const f=fixture({missingClinic:true});assert.equal((await f.request()).status,500);assert.equal(f.payloads.length,0);
});
test("provider HTTP failure stores only status and never provider body", async () => {
  const f=fixture({httpStatus:403}); const res=await f.request();assert.equal(res.status,500);
  assert.deepEqual(await res.json(),{error:"Email provider returned 403"});
  assert.deepEqual(f.updates[0].value,{email_status:"failed",email_error:"Email provider returned 403"});
  assert.equal(f.updates[0].filters.email_status,"pending");
});
test("transport exception stores only fixed error and never exception detail", async () => {
  const f=fixture({throwTransport:true});const res=await f.request();assert.equal(res.status,500);
  assert.deepEqual(await res.json(),{error:"Email provider request failed"});
  assert.deepEqual(f.updates[0].value,{email_status:"failed",email_error:"Email provider request failed"});
  assert.doesNotMatch(JSON.stringify(f.updates),/SYNTHETIC_PRIVATE_TRANSPORT_DETAIL/);
});

test("edge callback fails closed for missing or wrong sender", async () => {
  for (const from of ["", "DGTL Dental <noreply@goodbusinesshq.com>", "hello@outreach.dgtldental.com"]) {
    const f = fixture({from}); const res = await f.request();
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), {error:"DGTL callback sender is not configured"});
    assert.equal(f.payloads.length,0);
    assert.equal(f.updates[0].value.email_status,"failed");
  }
});
test("unexpected DB exception is sanitized", async () => {
  const f = fixture({throwDb:true}); const res=await f.request();
  assert.equal(res.status,500); assert.deepEqual(await res.json(),{error:"Could not send email."});
  assert.equal(f.payloads.length,0);
  assert.doesNotMatch(JSON.stringify(f.updates), /SYNTHETIC_PRIVATE_DB_DETAIL/);
});

test("caller-supplied clinic and recipient cannot override stored clinic route", async () => {
  const f = fixture();
  assert.equal((await f.request({clinicId:"other-synthetic-clinic", email:"other@example.com", to:"other@example.com"})).status,200);
  assert.deepEqual(f.selects[1].filters,{clinic_id:"synthetic-clinic"});
  assert.deepEqual(f.payloads[0].to,["practice@example.com"]);
  assert.doesNotMatch(JSON.stringify(f.payloads),/other@example\.com/);
});
test("unknown lead does not attempt provider delivery", async () => {
  const f=fixture({noLead:true});const res=await f.request();
  assert.equal(res.status,500);assert.deepEqual(await res.json(),{error:"Lead not found."});
  assert.equal(f.payloads.length,0);
});

test("edge retries and direct transport use the same opaque key for the same saved callback", async () => {
  const f = fixture();
  assert.equal((await f.request()).status, 200);
  assert.equal((await f.request()).status, 200);
  assert.equal(f.keys.length, 2);
  assert.equal(f.keys[0], f.keys[1]);
  assert.equal(f.keys[0], await callbackIdempotencyKey("synthetic-lead", "practice@example.com"));
  assert.match(f.keys[0], /^dgtl-callback\/[a-f0-9]{64}$/);
  assert.doesNotMatch(f.keys[0], /synthetic-lead|practice@example\.com/);
});
