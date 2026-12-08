import Stripe from "stripe";
import type { Env } from "./env.js";
import { rpc } from "./supabase.js";

export const LOCATION_PRICE_LOOKUP_KEY = "dgtl_location_monthly_99";
const LOOKUP_KEY = LOCATION_PRICE_LOOKUP_KEY;

export function isLiveStripeKey(key: string): boolean {
  return key.startsWith("sk_live_") || key.startsWith("rk_live_");
}

export function stripeClient(env: Env): Stripe {
  const key = env.stripeSecretKey;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  if (isLiveStripeKey(key)) {
    if (env.allowLiveStripe !== "true") {
      throw new Error("Refusing to use a live Stripe key. Set STRIPE_ALLOW_LIVE=true to allow it.");
    }
    return new Stripe(key);
  }
  if (!key.includes("_test_")) {
    throw new Error("Refusing to use this Stripe key.");
  }
  return new Stripe(key);
}

export async function locationPriceId(stripe: Stripe): Promise<string> {
  const existing = await stripe.prices.list({ lookup_keys: [LOOKUP_KEY], active: true, limit: 1 });
  if (existing.data[0]) return existing.data[0].id;

  const product = await stripe.products.create(
    {
      name: "DGTL Virtual Front Desk",
      description: "Virtual front desk for one dental office location.",
    },
    { idempotencyKey: "dgtl_location_product_v1" },
  );

  const price = await stripe.prices.create(
    {
      product: product.id,
      currency: "usd",
      unit_amount: 9900,
      recurring: { interval: "month" },
      lookup_key: LOOKUP_KEY,
      transfer_lookup_key: true,
    },
    { idempotencyKey: "dgtl_location_price_monthly_99_v1" },
  );
  return price.id;
}

export async function portalConfigurationId(stripe: Stripe): Promise<string> {
  for await (const item of stripe.billingPortal.configurations.list({ limit: 100 })) {
    if (item.metadata?.dgtl === "location" && item.active) return item.id;
  }

  const created = await stripe.billingPortal.configurations.create({
    metadata: { dgtl: "location" },
    business_profile: { headline: "Manage your DGTL subscription" },
    features: {
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: {
        enabled: true,
        mode: "at_period_end",
        proration_behavior: "none",
      },
    },
  });
  return created.id;
}

function idOf(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "id" in value && typeof value.id === "string") return value.id;
  return null;
}

export async function syncSubscription(env: Env, subscription: Stripe.Subscription, alert?: string | null) {
  const customerId = idOf(subscription.customer);
  if (!customerId) return;
  await rpc(env, "apply_billing_update", {
    p_secret: env.billingSecret,
    p_customer_id: customerId,
    p_subscription_id: subscription.id,
    p_status: subscription.status,
    p_trial_end: subscription.trial_end ? new Date(subscription.trial_end * 1000).toISOString() : null,
    p_alert: alert === undefined ? null : alert,
  });
}

export async function syncCustomerAlert(env: Env, customerId: string, alert: string) {
  await rpc(env, "apply_billing_update", {
    p_secret: env.billingSecret,
    p_customer_id: customerId,
    p_subscription_id: null,
    p_status: null,
    p_trial_end: null,
    p_alert: alert,
  });
}

export function randomIntegrationId(): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz";
  let suffix = "";
  for (let i = 0; i < 8; i += 1) suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `dgtl_location_trial_${suffix}`;
}

export async function customerIdFromCharge(stripe: Stripe, chargeId: string | null): Promise<string | null> {
  if (!chargeId) return null;
  const charge = await stripe.charges.retrieve(chargeId);
  return idOf(charge.customer);
}

export { idOf };
