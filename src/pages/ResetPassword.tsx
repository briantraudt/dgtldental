import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { CountedInput } from "@/components/TextFields";
import { FIELD_LIMITS } from "../../server/field-limits.ts";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { pathAfterLogin } from "@/lib/account";

export default function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError(updateError.message);
      setBusy(false);
      return;
    }
    setDone(true);
    const next = await pathAfterLogin();
    navigate(next);
  }

  return (
    <AppShell>
      <h1 className="text-3xl font-light tracking-tight">Set a new password</h1>
      <p className="mt-3 text-muted-foreground">Choose a password of at least 8 characters for your DGTL account.</p>
      {!ready && !done && (
        <p className="mt-6 text-sm text-muted-foreground">Open the reset link from your email on this page. If it expired, request a new one from the login page.</p>
      )}
      {ready && (
        <form onSubmit={onSubmit} className="dgtl-auth-form space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="new-password">New password</Label>
            <CountedInput id="new-password" type="password" autoComplete="new-password" required minLength={8} maxLength={FIELD_LIMITS.password} value={password} onChange={(event) => setPassword(event.target.value)} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Saving…" : "Save password"}</Button>
        </form>
      )}
    </AppShell>
  );
}

