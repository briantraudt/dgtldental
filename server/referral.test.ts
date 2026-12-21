import assert from "node:assert/strict";
import test from "node:test";
import { captureReferral, normalizeReferralCandidate, referralFromQuery, referralMetadata } from "../src/lib/referral.ts";

const code = "p-0123456789abcdef";
const second = "p-fedcba9876543210";
const query = (c: string) => "?utm_medium=referral&utm_campaign=partner-pilot&utm_source=" + c;
function store() {
  const map = new Map<string,string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string,v: string) => { map.set(k,v); }, removeItem: (k: string) => { map.delete(k); } };
}
test("accepts only dedicated opaque candidate codes; rejects arbitrary metadata", () => {
  assert.equal(referralFromQuery(query(code)), code);
  for (const bad of ["alice@example.com", "p-abc", "p-0123456789ABCDEF", "x".repeat(500), {}, null]) assert.equal(normalizeReferralCandidate(bad), undefined);
  assert.equal(referralFromQuery("?utm_source=" + code), undefined);
  assert.deepEqual(referralMetadata({ code }), {});
  assert.deepEqual(referralMetadata(code), { referral_candidate: code, referral_campaign: "partner-pilot" });
});
test("first valid candidate survives same-tab navigation, expires, and is not overwritten", () => {
  const storage = store();
  assert.equal(captureReferral(query(code), storage, 1000), code);
  assert.equal(captureReferral("", storage, 2000), code);
  assert.equal(captureReferral(query(second), storage, 3000), code);
  assert.equal(captureReferral("", storage, 1000+24*60*60*1000), undefined);
  assert.equal(captureReferral(query(second), storage, 1000+24*60*60*1000), second);
});
test("unavailable session storage does not block checkout", () => {
  const denied = { getItem() { throw Error("denied"); }, setItem() { throw Error("denied"); }, removeItem() { throw Error("denied"); } };
  assert.equal(captureReferral(query(code), denied, 1000), code);
  assert.equal(captureReferral("", denied, 1000), undefined);
});
