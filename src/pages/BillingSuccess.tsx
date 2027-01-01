import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { AppShell } from "@/components/AppShell";
import { api } from "@/lib/api";
import { trackSignupFunnel } from "@/lib/tracking";
import { checkoutConfirmationReady } from "@/lib/checkout-recovery";

export default function BillingSuccess() {
  const [params] = useSearchParams();
  const [message, setMessage] = useState("Confirming your trial…");

  useEffect(() => {
    const sessionId = params.get("session_id");
    if (!sessionId) {
      void trackSignupFunnel("checkout_confirm_missing");
      setMessage("We don’t have a checkout confirmation yet. Review billing to continue.");
      return;
    }
    let current = true;
    setMessage("Confirming your trial…");
    api("/api/billing/confirm", { sessionId })
      .then(async (result) => {
        if (!current) return;
        if (!checkoutConfirmationReady(result)) {
          void trackSignupFunnel("checkout_confirm_unready");
          setMessage("Your trial or subscription is not confirmed yet. Check again or review billing in your dashboard.");
          return;
        }
        await trackSignupFunnel("checkout_confirmed");
        if (current) window.location.href = "/onboarding";
      })
      .catch(() => {
        if (!current) return;
        void trackSignupFunnel("checkout_confirm_failed");
        setMessage("We could not confirm your trial or subscription. Refresh this page to check again, or review billing in your dashboard.");
      });
    return () => { current = false; };
  }, [params]);

  return (
    <AppShell>
      <h1 className="text-3xl font-light tracking-tight">Confirm your trial</h1>
      <p className="mt-4 text-muted-foreground" role="status">{message}</p>
      <div className="mt-6 flex flex-wrap items-center gap-4">{message !== "Confirming your trial…" && params.get("session_id") && <Button type="button" onClick={() => window.location.reload()}>Check again</Button>}<Link to="/dashboard?checkout=resume" className="text-primary text-sm underline">Review billing in your dashboard</Link></div>
    </AppShell>
  );
}
