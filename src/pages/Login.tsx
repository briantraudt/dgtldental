import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { CountedInput } from "@/components/TextFields";
import { FIELD_LIMITS } from "../../server/field-limits.ts";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { passwordResetRedirect, pathAfterLogin } from "@/lib/account";

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (signInError) {
      setError(signInError.message);
      setBusy(false);
      return;
    }
    navigate(await pathAfterLogin());
  }

  async function sendReset() {
    if (!email.trim()) {
      setError("Enter your email first, then choose Forgot password.");
      return;
    }
    setBusy(true);
    setError("");
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: passwordResetRedirect(),
    });
    setBusy(false);
    if (resetError) {
      setError(resetError.message);
      return;
    }
    setResetSent(true);
  }

  return (
    <AppShell>
      <h1 className="text-3xl font-light tracking-tight">Log in</h1>
      <form onSubmit={onSubmit} className="dgtl-auth-form space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <CountedInput id="email" type="email" autoComplete="email" required maxLength={FIELD_LIMITS.email} value={email} onChange={(event) => setEmail(event.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <CountedInput id="password" type="password" autoComplete="current-password" required maxLength={FIELD_LIMITS.password} value={password} onChange={(event) => setPassword(event.target.value)} />
        </div>
        {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        {resetSent && <p className="text-sm text-primary">Check your email for a link to set a new password.</p>}
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Logging in…" : "Log in"}</Button>
        <button type="button" onClick={sendReset} className="text-sm text-primary hover:text-primary/80" disabled={busy}>
          Forgot password?
        </button>
      </form>
      <p className="mt-4 text-sm text-muted-foreground">
        New office? <Link to="/signup" className="text-primary">Start a free trial</Link>
      </p>
    </AppShell>
  );
}

