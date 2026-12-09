import { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { api } from "@/lib/api";

export default function Unsubscribe() {
  const [message, setMessage] = useState("Turning off setup reminders…");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    api("/api/nudges/unsubscribe", { clinicId: params.get("clinic") || "", token: params.get("token") || "" })
      .then(() => setMessage("You will not get more setup reminders."))
      .catch(() => setMessage("That unsubscribe link did not work. You can ignore future reminders."));
  }, []);

  return (
    <AppShell>
      <h1 className="text-3xl font-light">Setup reminders</h1>
      <p className="mt-4 text-muted-foreground">{message}</p>
    </AppShell>
  );
}
