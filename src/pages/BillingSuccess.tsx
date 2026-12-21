import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { api } from "@/lib/api";
import { clearBrowserReferralCandidate } from "@/lib/referral";

export default function BillingSuccess() {
  const [params] = useSearchParams();
  const [message, setMessage] = useState("Confirming your trial…");

  useEffect(() => {
    const sessionId = params.get("session_id");
    if (!sessionId) {
      setMessage("Missing checkout session.");
      return;
    }
    api("/api/billing/confirm", { sessionId })
      .then(() => {
        clearBrowserReferralCandidate();
        window.location.href = "/onboarding";
      })
      .catch((error: Error) => setMessage(error.message));
  }, [params]);

  return (
    <AppShell>
      <h1 className="text-3xl font-light tracking-tight">Trial checkout</h1>
      <p className="mt-4 text-muted-foreground">{message}</p>
      <Link to="/dashboard" className="mt-6 inline-block text-primary text-sm">Go to the dashboard</Link>
    </AppShell>
  );
}
