import { useState } from "react";
import toothIcon from "@/assets/tooth-icon.png";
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
      <h1>Dental questions, without a diagnosis.</h1>
      <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
        Not dental advice. Don't share symptoms or health details. If this is an emergency, call 911. For your own mouth, call a dental office.
      </p>
      <div className="dgtl-qa-transcript mt-6" role="log" aria-live="polite" aria-label="Dental education conversation">
        {turns.map((turn, index) => (
          <div key={index} className="dgtl-qa-turn" data-speaker={turn.role}>
            <div className="dgtl-qa-speaker">{turn.role === "assistant" ? <><img src={toothIcon} alt="" /> DGTL</> : "You"}</div>
            <p>{turn.text}</p>
          </div>
        ))}
        {busy && <p className="py-3 text-sm text-muted-foreground">Preparing an answer…</p>}
      </div>
      <form onSubmit={onSubmit} className="mt-3 flex gap-2">
        <div className="min-w-0 flex-1">
          <CountedInput value={message} onChange={(event) => setMessage(event.target.value)} aria-label="General dental question" placeholder="How often should I brush?" maxLength={500} />
        </div>
        <Button type="submit" disabled={busy}>Ask</Button>
      </form>
      <div className="dgtl-qa-footer mt-8">
        <h2 className="text-lg font-medium">Run a dental office?</h2>
        <p className="mt-2 text-sm text-muted-foreground">Answer routine patient questions and collect callback requests on your dental website, 24/7. 14 days free, then $99/month per location. No setup fee. Card required.</p>
        <Link to="/signup" className="mt-4 inline-flex rounded-xl bg-primary px-4 py-2 text-sm text-primary-foreground">Start free trial</Link>
      </div>
    </AppShell>
  );
}

