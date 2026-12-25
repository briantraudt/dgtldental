import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { api } from "@/lib/api";
import { trackSignupFunnel } from "@/lib/tracking";

export default function BillingSuccess() {
  const [params] = useSearchParams();
  const [message, setMessage] = useState("Confirming your trial…");

  useEffect(() => {
    const sessionId = params.get("session_id");
    if (!sessionId) {
      void trackSignupFunnel("checkout_confirm_missing");
      setMessage("Missing checkout session.");
      return;
    }
    api("/api/billing/confirm", { sessionId })
      .then(async () => {
        await trackSignupFunnel("checkout_confirmed");
        window.location.href = "/onboarding";
      })
      .catch((error: Error) => {
        void trackSignupFunnel("checkout_confirm_failed");
        setMessage(error.message);
      });
  }, [params]);

  return (
    <AppShell>
      <h1 className="text-3xl font-light tracking-tight">Trial checkout</h1>
      <p className="mt-4 text-muted-foreground">{message}</p>
      <Link to="/dashboard" className="mt-6 inline-block text-primary text-sm">Go to the dashboard</Link>
    </AppShell>
  );
}
