import { useState } from "react";
import { Link } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { CountedInput } from "@/components/TextFields";
import { api } from "@/lib/api";

type Turn = { role: "user" | "assistant"; text: string };

export default function Ask() {
  const [message, setMessage] = useState("");
  const [turns, setTurns] = useState<Turn[]>([
    {
      role: "assistant",
      text: "Ask a general question about brushing, checkups, or what a dental visit is like. I can't diagnose or recommend treatment, and I won't keep health details.",
    },
  ]);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const text = message.trim();
    if (!text) return;
    setMessage("");
    setTurns((current) => [...current, { role: "user", text }]);
    setBusy(true);
    try {
      const result = await api<{ reply: string; redactUser: boolean }>("/api/ask", { message: text });
      setTurns((current) => {
        const next = [...current];
        if (result.redactUser) {
          const last = next.length - 1;
          if (next[last]?.role === "user") next[last] = { role: "user", text: "Health details were not kept." };
        }
        return [...next, { role: "assistant", text: result.reply }];
      });
    } catch (error) {
      setTurns((current) => [...current, { role: "assistant", text: error instanceof Error ? error.message : "Try again in a moment." }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <p className="text-xs uppercase tracking-wide text-primary">Patient education</p>
      <h1 className="mt-2 text-3xl font-light tracking-tight">Dental questions, without a diagnosis</h1>
      <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
        Not dental advice. Don't share symptoms or health details. If this is an emergency, call 911. For your own mouth, call a dental office.
      </p>
      <div className="mt-6 space-y-3 rounded-2xl border border-border bg-secondary/40 p-4 min-h-64">
        {turns.map((turn, index) => (
          <p key={index} className={turn.role === "user" ? "text-right text-sm" : "text-sm leading-relaxed"}>
            <span className={turn.role === "user" ? "inline-block rounded-2xl bg-primary px-3 py-2 text-primary-foreground" : "inline-block rounded-2xl bg-background px-3 py-2 border border-border"}>
              {turn.text}
            </span>
          </p>
        ))}
      </div>
      <form onSubmit={onSubmit} className="mt-3 flex gap-2">
        <div className="min-w-0 flex-1">
          <CountedInput value={message} onChange={(event) => setMessage(event.target.value)} placeholder="How often should I brush?" maxLength={500} />
        </div>
        <Button type="submit" disabled={busy}>Ask</Button>
      </form>
      <div className="mt-8 rounded-2xl border border-border p-5">
        <h2 className="text-lg font-medium">Run a dental office?</h2>
        <p className="mt-2 text-sm text-muted-foreground">Put DGTL on your site. $99 a month per location, 14-day free trial, no setup fee.</p>
        <Link to="/signup" className="mt-4 inline-flex rounded-xl bg-primary px-4 py-2 text-sm text-primary-foreground">Put DGTL on your site</Link>
      </div>
    </AppShell>
  );
}
