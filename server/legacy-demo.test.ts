import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { retiredChat } from "../supabase/functions/_shared/retired-chat.ts";
import { officeDemoExamples } from "../src/components/landing/chat/office-demo-examples.ts";

const source = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("retired chat OPTIONS is bodyless and CORS-compatible", async () => {
  const response = retiredChat(new Request("https://example.invalid", { method: "OPTIONS" }));
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), "*");
  assert.match(response.headers.get("access-control-allow-headers") || "", /content-type/);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(await response.text(), "");
});

for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"]) {
  test("retired chat responds without reading " + method + " input", async () => {
    const input = new Proxy({ method }, {
      get(target, key) {
        assert.equal(key, "method", "never read a payload, header or URL");
        return target.method;
      },
    });
    const response = retiredChat(input);
    assert.equal(response.status, 410);
    assert.equal(response.headers.get("cache-control"), "no-store");
    if (method === "HEAD") assert.equal(await response.text(), "");
    else assert.deepEqual(await response.json(), { error: "This chat is no longer available. Visit the practice website for office information." });
  });
}

test("retirement does not parse or echo malformed content", async () => {
  const req = new Request("https://example.invalid/chat", { method: "POST", body: "SYNTHETIC_NOT_JSON", headers: { "content-type": "application/json" } });
  const response = retiredChat(req);
  assert.equal(req.bodyUsed, false);
  assert.equal(response.status, 410);
  assert.ok(!(await response.text()).includes("SYNTHETIC_NOT_JSON"));
});

for (const slug of ["chat-ai", "staging-chat", "demo-chat"]) {
  test(slug + " delegates only to the common retirement response", () => {
    const text = source("supabase/functions/" + slug + "/index.ts");
    assert.equal(text, 'import { retiredChat } from "../_shared/retired-chat.ts";\n\nDeno.serve(retiredChat);\n');
  });
}

test("only fixed office examples, no data entry or simulated booking", () => {
  assert.deepEqual(officeDemoExamples.map(e => e.key), ["hours", "insurance", "new-patients", "callback"]);
  assert.match(officeDemoExamples[0].answer, /example office/i);
  assert.match(officeDemoExamples[1].answer, /do not share/i);
  assert.match(officeDemoExamples[2].answer, /contact the front desk/i);
  assert.match(officeDemoExamples[3].answer, /no request is sent/i);
  const demo = source("src/components/landing/chat/DemoChat.tsx");
  assert.match(demo, /officeDemoExamples\.map/);
  assert.match(demo, /aria-pressed/);
  assert.match(demo, /aria-live="polite"/);
  assert.match(demo, /onComplete\(\)/);
  assert.doesNotMatch(demo, /<(form|input|textarea)\b|\b(fetch|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|trackEvent)\b|functions\/v1/);
});

test("old demo URL now offers a local office demo and correct trial terms", () => {
  const ask = source("src/pages/Ask.tsx");
  assert.match(ask, /<DemoChat onComplete=/);
  assert.match(ask, /navigate\("\/signup"\)/);
  assert.match(ask, /fictional example, not dental advice/);
  assert.match(ask, /\$99 per location per month after a 14-day trial/);
  assert.match(ask, /Card required/);
  assert.doesNotMatch(ask, /<(form|input|textarea)\b|\/api\/ask|\b(fetch|api|trackEvent)\s*\(/);
  const shell = source("src/components/AppShell.tsx");
  assert.equal((shell.match(/>Try demo<\/Link>/g) || []).length, 2);
});

test("current widget still uses its own nonlegacy route", () => {
  const widget = source("public/widget.js");
  assert.match(widget, /post\("\/api\/widget\/chat"/);
  assert.doesNotMatch(widget, /functions\/v1\/(?:chat-ai|staging-chat|demo-chat)/);
});

test("all three edge entrypoints register the same tested handler", async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "Deno");
  const registered: unknown[] = [];
  Object.defineProperty(globalThis, "Deno", { configurable: true, value: { serve: (handler: unknown) => registered.push(handler) } });
  try {
    await import("../supabase/functions/chat-ai/index.ts");
    await import("../supabase/functions/staging-chat/index.ts");
    await import("../supabase/functions/demo-chat/index.ts");
    assert.deepEqual(registered, [retiredChat, retiredChat, retiredChat]);
  } finally {
    if (original) Object.defineProperty(globalThis, "Deno", original);
    else Reflect.deleteProperty(globalThis, "Deno");
  }
});
