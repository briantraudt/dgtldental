import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createOnboardingSaveQueue, type SaveSnapshot } from "../src/lib/onboarding-save.ts";
import { emptyProfile } from "../src/lib/office-profile.ts";

function snapshot(): SaveSnapshot {
  return {
    clinicId: "synthetic-practice",
    draft: { name: "Example Dental", phone: "5125550100", address: "123 Sample Road, Austin TX 78701", hours: "Mon 9–5", services: ["Cleanings"], insurance: [], directions: "", bookingNote: "", about: "" },
    website: "https://example.invalid",
    profile: emptyProfile(),
    live: false,
  };
}

test("queued draft writes retain the exact imported profile and arrive in order", async () => {
  const writes: Record<string, unknown>[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const save = createOnboardingSaveQueue(async (id, patch) => {
    assert.equal(id, "synthetic-practice");
    writes.push(patch);
    if (writes.length === 1) await gate;
    return null;
  }, async () => { throw new Error("draft must not activate"); });
  const first = snapshot();
  first.profile.contact.email = "first@example.invalid";
  const a = save(first);
  const second = snapshot();
  second.profile.contact.email = "second@example.invalid";
  second.profile.booking.url = "https://example.invalid/book";
  const b = save(second);
  second.profile.contact.email = "mutated@example.invalid";
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(writes.length, 1);
  release();
  assert.deepEqual(await Promise.all([a,b]), [null,null]);
  assert.equal((writes[0].profile as typeof first.profile).contact.email, "first@example.invalid");
  assert.equal((writes[1].profile as typeof first.profile).contact.email, "second@example.invalid");
  assert.match(String(writes[1].booking_note), /example.invalid\/book/);
});

test("activation cannot run before required fields are saved or mark completion early", async () => {
  let writes = 0, activations = 0, rejectWrite = false, rejectActivation = true;
  const save = createOnboardingSaveQueue(async (_id, update) => {
    writes++;
    assert.notEqual(update.onboarding_complete, true);
    return rejectWrite ? "save failed" : null;
  }, async () => { activations++; return rejectActivation ? "activation failed" : null; });
  const invalid = snapshot(); invalid.live = true; invalid.draft.services = [];
  assert.match(await save(invalid) || "", /required/);
  assert.deepEqual([writes,activations],[0,0]);
  const active = snapshot(); active.live = true;
  rejectWrite = true;
  assert.equal(await save(active), "save failed");
  assert.deepEqual([writes,activations],[1,0]);
  rejectWrite = false;
  assert.equal(await save(active), "activation failed");
  assert.deepEqual([writes,activations],[2,1]);
  rejectActivation = false;
  assert.equal(await save(active), null);
  assert.deepEqual([writes,activations],[3,2]);
});

test("onboarding UI protects activation, saves before advancing, and opens install after success", () => {
  const source = readFileSync(new URL("../src/pages/Onboarding.tsx", import.meta.url), "utf8");
  assert.match(source, /step !== WIZARD_STEPS.length - 1 \|\| !active/);
  assert.match(source, /revision !== revisionRef.current/);
  assert.match(source, /navigate\("\/dashboard\?tab=install"\)/);
  assert.match(source, /setServicesText\(value\); changeDraft/);
  assert.match(source, /setInsuranceText\(value\); changeDraft/);
  const dashboard = readFileSync(new URL("../src/pages/Dashboard.tsx", import.meta.url), "utf8");
  assert.match(dashboard, /params.get\("tab"\) === "install"/);
  assert.match(dashboard, /await navigator.clipboard.writeText\(snippet\)/);
});
