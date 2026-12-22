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

const checkoutComingSoon = import.meta.env.VITE_CHECKOUT_MODE === "coming_soon";

export default function Signup() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ fullName: "", practiceName: "", email: "", phone: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { void trackSignupFunnel("signup_view"); }, []);

  function set(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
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

      void trackSignupFunnel("signup_registration_created");
      failureStage = "signup_signin_failed";
      const signedIn = await supabase.auth.signInWithPassword({ email: form.email.trim(), password: form.password });
      if (signedIn.error) throw signedIn.error;

      failureStage = "signup_checkout_failed";
      void trackSignupFunnel("signup_checkout_started");
      const checkout = await api<{ url?: string; alreadyActive?: boolean; comingSoon?: boolean; needsBilling?: boolean }>("/api/checkout", { clinicId: created.clinicId });
      if (checkout.comingSoon) {
        failureStage = "signup_checkout_unavailable";
        throw new Error("Paid signup is not open yet. Email hello@dgtldental.com and we will set your office up.");
      }
      if (checkout.url) {
        await trackSignupFunnel("signup_checkout_redirect");
        window.location.href = checkout.url;
        return;
      }
      await trackSignupFunnel(checkout.alreadyActive ? "signup_already_active" : checkout.needsBilling ? "signup_checkout_billing_required" : "signup_checkout_missing_url");
      navigate("/onboarding");
    } catch (err) {
      void trackSignupFunnel(failureStage);
      setError(err instanceof Error ? err.message : "Could not start the trial.");
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <h1 className="text-3xl font-light tracking-tight">{checkoutComingSoon ? "Signup is opening soon" : "Start your 14-day free trial"}</h1>
      <p className="mt-3 text-muted-foreground leading-relaxed">
        {checkoutComingSoon
          ? "Paid signup is not open yet. Email hello@dgtldental.com and we will set your office up. The plan will be $99 a month per location, with a 14-day free trial and no setup fee."
          : "$99 a month per location after the trial. No setup fee. A card is required, and you can cancel in the billing portal before the trial ends."}
      </p>
      {checkoutComingSoon ? (
        <a href="mailto:hello@dgtldental.com" className="mt-8 inline-flex rounded-xl bg-primary px-4 py-3 text-sm text-primary-foreground">Email hello@dgtldental.com</a>
      ) : null}
      <form onSubmit={onSubmit} className={`mt-8 space-y-4 ${checkoutComingSoon ? "hidden" : ""}`}>
        <Field label="Your name" maxLength={FIELD_LIMITS.name} value={form.fullName} onChange={(value) => set("fullName", value)} />
        <Field label="Practice name" maxLength={FIELD_LIMITS.name} value={form.practiceName} onChange={(value) => set("practiceName", value)} />
        <Field label="Office phone" maxLength={FIELD_LIMITS.phone} value={form.phone} onChange={(value) => set("phone", value)} type="tel" />
        <Field label="Email" maxLength={FIELD_LIMITS.email} value={form.email} onChange={(value) => set("email", value)} type="email" />
        <Field label="Password" maxLength={FIELD_LIMITS.password} value={form.password} onChange={(value) => set("password", value)} type="password" />
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Starting checkout…" : "Continue to checkout"}
        </Button>
      </form>
      <p className="mt-4 text-sm text-muted-foreground">
        Already have an account? <Link to="/login" className="text-primary">Log in</Link>
      </p>
      <p className="mt-6 text-xs text-muted-foreground leading-relaxed">
        By continuing you agree to the <Link to="/terms" className="underline">Terms</Link> and <Link to="/privacy" className="underline">Privacy Policy</Link> (drafts).
      </p>
    </AppShell>
  );
}

function Field({ label, value, onChange, type = "text", maxLength }: { label: string; value: string; maxLength: number; onChange: (value: string) => void; type?: string }) {
  const id = label.toLowerCase().replace(/[^a-z]+/g, "-");
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <CountedInput id={id} required maxLength={maxLength} value={value} type={type} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}
