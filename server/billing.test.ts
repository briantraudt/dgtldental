import assert from "node:assert/strict";
import test from "node:test";
import { LOCATION_PRICE_LOOKUP_KEY, isLiveStripeKey, stripeClient } from "./billing.js";
import type { Env } from "./env.js";

function env(stripeSecretKey: string, allowLiveStripe = ""): Env {
  return {
    supabaseUrl: "https://example.supabase.co",
    supabaseAnonKey: "anon",
    billingSecret: "secret",
    stripeSecretKey,
    stripeWebhookSecret: "",
    resendApiKey: "",
    resendFrom: "DGTL <noreply@example.com>",
    checkoutMode: "",
    allowLiveStripe,
  };
}

test("refuses a restricted live key unless STRIPE_ALLOW_LIVE is exactly true", () => {
  assert.equal(isLiveStripeKey("rk_live_restricted"), true);
  assert.throws(
    () => stripeClient(env("rk_live_restricted")),
    /Refusing to use a live Stripe key/,
  );
  assert.throws(
    () => stripeClient(env("rk_live_restricted", "false")),
    /Refusing to use a live Stripe key/,
  );
  assert.throws(
    () => stripeClient(env("rk_live_restricted", "TRUE")),
    /Refusing to use a live Stripe key/,
  );
  assert.doesNotThrow(() => stripeClient(env("rk_live_restricted", "true")));
});

test("refuses a secret live key unless the flag is set", () => {
  assert.equal(isLiveStripeKey("sk_live_secret"), true);
  assert.throws(() => stripeClient(env("sk_live_secret")), /Refusing to use a live Stripe key/);
  assert.doesNotThrow(() => stripeClient(env("sk_live_secret", "true")));
});

test("accepts test keys, including restricted and sandbox keys, without the live flag", () => {
  for (const key of ["sk_test_secret", "rk_test_restricted", "rkcs_test_sandbox"]) {
    assert.equal(isLiveStripeKey(key), false);
    assert.doesNotThrow(() => stripeClient(env(key)));
  }
});

test("refuses a missing or unrecognized key", () => {
  assert.throws(() => stripeClient(env("")), /STRIPE_SECRET_KEY is not set/);
  assert.throws(() => stripeClient(env("not-a-stripe-key")), /Refusing to use this Stripe key/);
});

test("looks up the monthly location price by its lookup key", () => {
  assert.equal(LOCATION_PRICE_LOOKUP_KEY, "dgtl_location_monthly_99");
});
