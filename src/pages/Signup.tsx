import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
    <AppShell>
      <div className="dgtl-signup">
        <section className="signup-intro" aria-labelledby="trial-heading">
          <h1 id="trial-heading">{checkoutComingSoon ? "Signup is opening soon" : "Start your free trial."}</h1>
          {checkoutComingSoon ? (
            <p>Paid signup is not open yet. Email us and we will set your office up.</p>
          ) : (
            <>
              <p className="signup-price">14 days free, then <strong>$99/month per location.</strong></p>
              <p className="signup-terms">No setup fee. Card required. Cancel in the billing portal before the trial ends.</p>
            </>
          )}
        </section>
        {checkoutComingSoon ? (
          <a href="mailto:hello@dgtldental.com" className="signup-contact">Email hello@dgtldental.com</a>
        ) : (
          <form onSubmit={onSubmit} className="signup-form" aria-label="Create your account">
            <div className="signup-fields">
              <Field label="Your name" autoComplete="name" maxLength={80} minLength={2} value={form.fullName} onChange={(value) => set("fullName", value)} />
              <Field label="Practice name" autoComplete="organization" maxLength={FIELD_LIMITS.name} minLength={2} value={form.practiceName} onChange={(value) => set("practiceName", value)} />
              <Field label="Email" autoComplete="email" maxLength={FIELD_LIMITS.email} value={form.email} onChange={(value) => set("email", value)} type="email" />
              <Field label="Office phone" autoComplete="tel" maxLength={FIELD_LIMITS.phone} value={form.phone} onChange={(value) => set("phone", value)} type="tel" />
              <Field label="Password" autoComplete="new-password" maxLength={FIELD_LIMITS.password} minLength={8} hint="At least 8 characters" value={form.password} onChange={(value) => set("password", value)} type="password" />
            </div>
            {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
            <Button type="submit" className="w-full" disabled={busy || recovery !== null}>
              {busy ? "Starting checkout…" : recovery ? "Account created" : "Continue to secure checkout"}
            </Button>
            {!busy && recovery && <p className="text-sm">Your account is saved. {recovery === "dashboard" ? <Link className="text-primary underline" to="/dashboard?checkout=resume">Continue checkout from your dashboard</Link> : <Link className="text-primary underline" to="/login">Log in to continue checkout</Link>}.</p>}
            <p className="signup-legal">By continuing, you agree to the <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link> (drafts).</p>
          </form>
        )}
      </div>
    </AppShell>
  );
}
 
function Field({ label, value, onChange, type = "text", maxLength, minLength, autoComplete, hint }: { label: string; value: string; maxLength: number; minLength?: number; onChange: (value: string) => void; type?: string; autoComplete?: string; hint?: string }) {
  const id = label.toLowerCase().replace(/[^a-z]+/g, "-");
  return (
    <div className={`signup-field ${type === "password" ? "signup-password" : ""}`}>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} required minLength={minLength} maxLength={maxLength} value={value} type={type} autoComplete={autoComplete} aria-describedby={hint ? id + "-hint" : undefined} onChange={(event) => onChange(event.target.value)} />
      {hint && <span id={id + "-hint"} className="signup-hint">{hint}</span>}
    </div>
  );
}
