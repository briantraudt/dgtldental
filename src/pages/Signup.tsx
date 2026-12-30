import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { CountedInput } from "@/components/TextFields";
import { FIELD_LIMITS } from "../../server/field-limits.ts";
import { Label } from "@/components/ui/label";
import { supabase, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/integrations/supabase/client";
import { api } from "@/lib/api";
import { trackSignupFunnel } from "@/lib/tracking";
import type { SignupFunnelEvent } from "@/lib/signup-funnel";
import { checkoutOutcome, type CheckoutResponse } from "@/lib/checkout-recovery";

const checkoutComingSoon = import.meta.env.VITE_CHECKOUT_MODE === "coming_soon";

export default function Signup() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ fullName: "", practiceName: "", email: "", phone: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [recovery, setRecovery] = useState<"login" | "dashboard" | null>(null);

  useEffect(() => { void trackSignupFunnel("signup_view"); }, []);

  function set(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || recovery) return;
    setBusy(true);
    setError("");
    void trackSignupFunnel("signup_submit");
    let failureStage: SignupFunnelEvent = "signup_registration_failed";
    try {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/register-practice`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
        },
        body: JSON.stringify(form),
      });
      const created = await response.json();
      if (!response.ok) throw new Error(created.error || "Could not create the account.");

      setRecovery("login");
      void trackSignupFunnel("signup_registration_created");
      failureStage = "signup_signin_failed";
      const signedIn = await supabase.auth.signInWithPassword({ email: form.email.trim(), password: form.password });
      if (signedIn.error) throw signedIn.error;
      setRecovery("dashboard");
      failureStage = "signup_checkout_failed";
      void trackSignupFunnel("signup_checkout_started");

      const checkout = checkoutOutcome(await api<CheckoutResponse>("/api/checkout", { clinicId: created.clinicId }));
      switch (checkout.kind) {
        case "unavailable":
          failureStage = "signup_checkout_unavailable";
          throw new Error("Paid signup is not open yet. Email hello@dgtldental.com and we will set your office up.");
        case "redirect":
          await trackSignupFunnel("signup_checkout_redirect");
          window.location.href = checkout.url;
          return;
        case "active":
          await trackSignupFunnel("signup_already_active");
          navigate("/onboarding");
          return;
        case "billing":
          await trackSignupFunnel("signup_checkout_billing_required");
          navigate("/dashboard?checkout=resume");
          return;
        case "missing":
          failureStage = "signup_checkout_missing_url";
          throw new Error("Checkout could not open. Your account is saved; continue from your dashboard.");
      }
    } catch (err) {
      void trackSignupFunnel(failureStage);
      setError(err instanceof Error ? err.message : "Could not start the trial.");
      setBusy(false);
    }
  }

  return (
    <AppShell wide>
      <div className="dgtl-plan">
        <section className="dgtl-plan-info" aria-labelledby="trial-heading">
          <h1 id="trial-heading">{checkoutComingSoon ? "Signup is opening soon" : "Start your 14-day free trial."}</h1>
          <p className="mt-4 text-muted-foreground leading-relaxed">
            {checkoutComingSoon
              ? "Paid signup is not open yet. Email hello@dgtldental.com and we will set your office up."
              : "Make your front desk available even after hours."}
          </p>
          <div className="dgtl-plan-summary">
            <div className="dgtl-plan-price"><strong>$99</strong><span>per location / month<br />after the 14-day trial</span></div>
            <p>No setup fee. A card is required. Cancel in the billing portal before the trial ends.</p>
          </div>
          <ul className="dgtl-plan-checklist" aria-label="Included in DGTL">
            <li>Answers based on your practice information</li>
            <li>Patient callback requests</li>
            <li>Your own office workspace</li>
          </ul>
        </section>
        <section className="dgtl-plan-form" aria-labelledby="account-heading">
          <h2 id="account-heading">{checkoutComingSoon ? "Get in touch" : "Create your account"}</h2>
          {checkoutComingSoon ? (
            <a href="mailto:hello@dgtldental.com" className="mt-6 inline-flex bg-primary px-4 py-3 text-sm text-primary-foreground">Email hello@dgtldental.com</a>
          ) : (
            <form onSubmit={onSubmit} className="space-y-4">
              <Field label="Your name" autoComplete="name" maxLength={FIELD_LIMITS.name} value={form.fullName} onChange={(value) => set("fullName", value)} />
              <Field label="Practice name" autoComplete="organization" maxLength={FIELD_LIMITS.name} value={form.practiceName} onChange={(value) => set("practiceName", value)} />
              <Field label="Office phone" autoComplete="tel" maxLength={FIELD_LIMITS.phone} value={form.phone} onChange={(value) => set("phone", value)} type="tel" />
              <Field label="Email" autoComplete="email" maxLength={FIELD_LIMITS.email} value={form.email} onChange={(value) => set("email", value)} type="email" />
              <Field label="Password" autoComplete="new-password" maxLength={FIELD_LIMITS.password} value={form.password} onChange={(value) => set("password", value)} type="password" />
              {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
              <Button type="submit" className="w-full" disabled={busy || recovery !== null}>
                {busy ? "Starting checkout…" : recovery ? "Account created" : "Continue to checkout"}<span className="dgtl-shell-arrow" aria-hidden="true" />
              </Button>
              {!busy && recovery && <p className="text-sm">Your account is saved. {recovery === "dashboard" ? <Link className="text-primary underline" to="/dashboard?checkout=resume">Continue checkout from your dashboard</Link> : <Link className="text-primary underline" to="/login">Log in to continue checkout</Link>}.</p>}
            </form>
          )}
          <p className="mt-4 text-sm text-muted-foreground">
            Already have an account? <Link to="/login" className="text-primary">Log in</Link>
          </p>
          <p className="mt-6 text-xs text-muted-foreground leading-relaxed">
            By continuing you agree to the <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link> (drafts).
          </p>
        </section>
      </div>
    </AppShell>
  );
}

function Field({ label, value, onChange, type = "text", maxLength, autoComplete }: { label: string; value: string; maxLength: number; onChange: (value: string) => void; type?: string; autoComplete?: string }) {
  const id = label.toLowerCase().replace(/[^a-z]+/g, "-");
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <CountedInput id={id} required maxLength={maxLength} value={value} type={type} autoComplete={autoComplete} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

