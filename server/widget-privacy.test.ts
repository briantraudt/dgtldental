import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// Exercise the exact handlers and widget form with injected synthetic data only.
// No database, mail provider, browser session, or live practice is used.
const source = readFileSync(new URL("./handlers.ts", import.meta.url), "utf8");
const widget = readFileSync(new URL("../public/widget.js", import.meta.url), "utf8");
function between(s: string, start: string, end: string) {
  const first = s.indexOf(start);
  const last = s.indexOf(end, first + start.length);
  assert.ok(first >= 0 && last > first);
  return s.slice(first, last);
}

function handlerFixture(options: { active?: boolean; originAllowed?: boolean; rateAllowed?: boolean; email?: string } = {}) {
  const calls: { name: string; args: Record<string, unknown> }[] = [];
  const notifications: unknown[] = [];
  const code = between(source, "export async function handleWidgetChat(", "export async function handleSetupNudges(")
    .replaceAll("export async function", "async function")
    .replaceAll("(env: Env, req: RequestContext): Promise<ApiResult>", "(env, req)")
    .replaceAll(" as Record<string, unknown>", "")
    .replace("(value: string): string", "(value)")
    .replace(" as { id: string; notifyEmail: string; practiceName: string; extraEmails?: string } | null", "");
  const rpc = async (_env: unknown, name: string, args: Record<string, unknown>) => {
    calls.push({ name, args });
    if (name === "load_widget_knowledge") return options.active === false ? null : {};
    if (name === "record_visitor_lead") return options.active === false ? null : { id: "synthetic-lead", notifyEmail: "office@example.com" };
    return true;
  };
  const handlers = new Function("rpc", "fail", "originAllowed", "header", "allowRate", "asKnowledge", "answerFromKnowledge", "deliverLeadEmail",
    code + "\nreturn {handleWidgetChat, handleWidgetLead};")(
      rpc, (status: number, error: string) => ({ status, body: { error } }),
      () => options.originAllowed !== false, () => "https://example.com",
      async () => options.rateAllowed !== false, () => ({}),
      () => ({ text: "SYNTHETIC_PRIVATE_RESPONSE", showLead: true }),
      async (_env: unknown, lead: unknown) => { notifications.push(lead); return options.email ?? "sent"; });
  const env = { billingSecret: "synthetic" };
  return {
    calls, notifications,
    chat: (message: string) => handlers.handleWidgetChat(env, { body: { clinicId: "synthetic-clinic", sessionId: "synthetic-session", message }, headers: {} }),
    lead: (reason: unknown, extra: Record<string, unknown> = {}) => handlers.handleWidgetLead(env, { body: { clinicId: "synthetic-clinic", sessionId: "synthetic-session", name: "Synthetic Contact", contact: "synthetic@example.com", reason, ...extra }, headers: {} }),
  };
}

test("widget chat preserves FAQ answer and count but persists neither input nor response", async () => {
  const f = handlerFixture();
  const result = await f.chat("SYNTHETIC_PRIVATE_VISITOR_TEXT");
  assert.equal(result.body.reply, "SYNTHETIC_PRIVATE_RESPONSE");
  assert.equal(result.body.showLead, true);
  const turn = f.calls.find(c => c.name === "record_widget_turn");
  assert.deepEqual(turn?.args, {p_secret:"synthetic", p_clinic_id:"synthetic-clinic", p_session_id:"synthetic-session", p_message:"[Office FAQ inquiry]", p_response:"[Office FAQ response]"});
  assert.doesNotMatch(JSON.stringify(f.calls), /SYNTHETIC_PRIVATE/);
});
test("widget chat retains inactive clinic, domain and rate guard", async () => {
  for (const [options, expected] of [[{active:false}, 404], [{originAllowed:false}, 403], [{rateAllowed:false}, 429]] as const) {
    const f = handlerFixture(options);
    assert.equal((await f.chat("Synthetic inquiry")).status, expected);
    assert.equal(f.calls.some(c => c.name === "record_widget_turn"), false);
  }
});
test("callback reason accepts only fixed administrative categories, including old widget input", async () => {
  const f = handlerFixture();
  const examples = [
    ["New patient inquiry", "New patient inquiry"], ["insurance", "Insurance question"],
    ["Office information", "Office information"], ["General callback request", "General callback request"],
    ["SYNTHETIC_PRIVATE_VISITOR_TEXT", "General callback request"],
    ["New patient inquiry with SYNTHETIC_PRIVATE_VISITOR_TEXT", "General callback request"],
    ["  NEW PATIENT  ", "New patient inquiry"], [{ arbitrary: "SYNTHETIC_PRIVATE_VISITOR_TEXT" }, "General callback request"],
  ];
  for (const [input, expected] of examples) assert.equal((await f.lead(input)).status, 200);
  const rows = f.calls.filter(c => c.name === "record_visitor_lead");
  assert.deepEqual(rows.map(c => c.args.p_reason), examples.map(x => x[1]));
  assert.ok(rows.every(c => c.args.p_clinic_id === "synthetic-clinic" && c.args.p_contact === "synthetic@example.com"));
  assert.doesNotMatch(JSON.stringify(rows), /SYNTHETIC_PRIVATE/);
  assert.ok(f.notifications.every(n => JSON.stringify(n) === JSON.stringify({id:"synthetic-lead",notifyEmail:"office@example.com"})));
});
test("missing reason, invalid contact and inactive clinic do not notify", async () => {
  const f = handlerFixture();
  assert.equal((await f.lead(" ")).status, 400);
  assert.equal((await f.lead("Insurance question", {contact:"invalid"})).status, 400);
  assert.equal(f.calls.length, 0);
  const inactive = handlerFixture({active:false});
  assert.equal((await inactive.lead("Insurance question")).status, 404);
  assert.equal(inactive.notifications.length, 0);
});
test("callback reports saved request separately from failed or skipped email", async () => {
  for (const email of ["sent", "failed", "skipped"]) {
    const f = handlerFixture({email});
    assert.deepEqual(await f.lead("Office information"), {status:200, body:{ok:true, email}});
  }
});

async function widgetFixture(result: Record<string, unknown>, phone = "") {
  let submit: ((e: { preventDefault(): void }) => void) | undefined;
  let resolve!: (value: Record<string, unknown>) => void;
  const pending = new Promise<Record<string, unknown>>(r => { resolve = r; });
  const calls: unknown[] = [];
  const bubbles: string[] = [];
  const button = {disabled:false};
  const box = {innerHTML:"", style:{}, setAttribute() {}, addEventListener(_e: string, cb: typeof submit) { submit = cb; }, querySelector() { return button; }, removed:false, remove() { this.removed = true; }};
  const log = {querySelector() { return null; }, appendChild() {}, scrollTop: 0, scrollHeight: 0};
  const code = between(widget, "  function leadForm()", "  function post(");
  const Form = class { get(key: string) { return {name:"Synthetic Contact", contact:"synthetic@example.com", reason:"Insurance question"}[key as "name"]; } };
  const leadForm = new Function("log","document","colors","FormData","post","addBubble","clinicId","sessionId","officePhone", code + "\nreturn leadForm;")(
    log, {createElement: () => box}, {line:"#ccc",ink:"#000",navy:"#111"}, Form,
    (path: string, payload: unknown) => { calls.push({path,payload}); return pending; }, (line: string) => bubbles.push(line),
    "synthetic-clinic","synthetic-session",phone);
  leadForm();
  assert.ok(submit);
  const event = {preventDefault(){}};
  submit(event);
  submit(event);
  assert.equal(calls.length, 1);
  assert.equal(button.disabled, true);
  resolve(result);
  await pending;
  return {box, calls, bubbles};
}
test("widget shows a fixed-purpose dropdown and blocks a second pending submit", async () => {
  const f = await widgetFixture({ok:true,email:"sent"});
  assert.match(f.box.innerHTML, /<select name="reason"/);
  for (const value of ["New patient inquiry","Insurance question","Office information","General callback request"]) assert.ok(f.box.innerHTML.includes(value));
  assert.doesNotMatch(f.box.innerHTML, /<input name="reason"|The office will call you/);
  assert.equal(f.box.removed, true);
  assert.match(f.bubbles[0], /request was saved and an email notification was submitted/);
});
test("widget never claims delivery after failed, skipped or missing notification confirmation", async () => {
  for (const result of [{ok:true,email:"failed"},{ok:true,email:"skipped"},{ok:true}]) {
    const f = await widgetFixture(result, "555-0100");
    assert.match(f.bubbles[0], /request was saved, but the office email notification could not be confirmed/);
    assert.match(f.bubbles[0], /555-0100/);
  }
});
test("widget does not expose provider errors or claim ambiguous save succeeded", async () => {
  const f = await widgetFixture({error:"SYNTHETIC_PRIVATE_PROVIDER_ERROR"});
  assert.match(f.bubbles[0], /could not confirm that your callback request was saved/);
  assert.doesNotMatch(f.bubbles[0], /SYNTHETIC_PRIVATE/);
});
