export type Env = {
  supabaseUrl: string;
  supabaseAnonKey: string;
  billingSecret: string;
  stripeSecretKey: string;
  stripeWebhookSecret: string;
  resendApiKey: string;
  resendFrom: string;
  checkoutMode: string;
  allowLiveStripe: string;
  cronSecret: string;
};

function clean(value: string | undefined): string {
  return (value || "").trim().replace(/^['"]|['"]$/g, "");
}

export function readEnv(source: Record<string, string | undefined> = process.env): Env {
  return {
    supabaseUrl: clean(source.SUPABASE_URL || source.VITE_SUPABASE_URL) || "https://qqshsywezmoxyzyytvnp.supabase.co",
    supabaseAnonKey: clean(source.SUPABASE_ANON_KEY || source.VITE_SUPABASE_PUBLISHABLE_KEY),
    billingSecret: source.BILLING_WRITER_SECRET || "",
    stripeSecretKey: source.STRIPE_SECRET_KEY || "",
    stripeWebhookSecret: source.STRIPE_WEBHOOK_SECRET || "",
    resendApiKey: source.RESEND_API_KEY || "",
    resendFrom: source.RESEND_FROM || "DGTL Dental <noreply@goodbusinesshq.com>",
    checkoutMode: clean(source.CHECKOUT_MODE),
    allowLiveStripe: clean(source.STRIPE_ALLOW_LIVE),
    cronSecret: clean(source.CRON_SECRET),
  };
}

export type ApiResult = {
  status: number;
  body: Record<string, unknown>;
};

export function fail(status: number, error: string): ApiResult {
  return { status, body: { error } };
}
