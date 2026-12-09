import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { api } from "@/lib/api";
import { practiceDb } from "@/lib/practice-db";

type Clinic = {
  clinic_id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  website_url: string | null;
  office_hours: string;
  services_offered: string[];
  insurance_accepted: string[];
  emergency_instructions: string;
  directions: string | null;
  booking_note: string | null;
  about: string | null;
  subscription_status: string | null;
  trial_ends_at: string | null;
  billing_alert: string | null;
  onboarding_complete: boolean;
  stripe_customer_id: string | null;
};

type Lead = { id: string; visitor_name: string; contact: string; reason: string; created_at: string; email_status: string };
type Message = { id: string; session_id: string | null; message_content: string; response_content: string; created_at: string };
type Qa = { id: string; question: string; answer: string };

export default function Dashboard() {
  const navigate = useNavigate();
  const [clinic, setClinic] = useState<Clinic | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [qa, setQa] = useState<Qa[]>([]);
  const [usage, setUsage] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [tab, setTab] = useState("leads");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        navigate("/login");
        return;
      }
      const db = practiceDb();
    const { data: row } = await db
      .from("clinics")
      .select("*")
      .eq("user_id", data.session.user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!row) {
      navigate("/signup");
      return;
    }
    const clinicRow = row as Clinic;
    const month = new Date();
    const monthKey = `${month.getUTCFullYear()}-${String(month.getUTCMonth() + 1).padStart(2, "0")}-01`;
    const [leadRes, messageRes, usageRes, qaRes] = await Promise.all([
      db.from("visitor_leads").select("*").eq("clinic_id", clinicRow.clinic_id).order("created_at", { ascending: false }).limit(50),
      db.from("chat_messages").select("*").eq("clinic_id", clinicRow.clinic_id).order("created_at", { ascending: false }).limit(100),
      db.from("usage_monthly").select("message_count").eq("clinic_id", clinicRow.clinic_id).eq("month", monthKey).maybeSingle(),
      db.from("custom_qa_pairs").select("*").eq("clinic_id", clinicRow.clinic_id).order("created_at", { ascending: false }),
    ]);
    if (cancelled) return;
    setClinic(clinicRow);
    setLeads((leadRes.data || []) as Lead[]);
    setMessages((messageRes.data || []) as Message[]);
    setUsage(Number((usageRes.data as { message_count?: number } | null)?.message_count || 0));
    setQa((qaRes.data || []) as Qa[]);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [navigate, version]);

  const snippet = clinic
    ? `<script src="${window.location.origin}/widget.js" data-clinic-id="${clinic.clinic_id}" async></script>`
    : "";

  const sessions = useMemo(() => {
    const groups = new Map<string, Message[]>();
    for (const message of [...messages].reverse()) {
      const key = message.session_id || message.id;
      groups.set(key, [...(groups.get(key) || []), message]);
    }
    return [...groups.entries()];
  }, [messages]);

  async function checkout() {
    if (!clinic) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ url?: string; needsBilling?: boolean; comingSoon?: boolean }>("/api/checkout", { clinicId: clinic.clinic_id });
      if (result.comingSoon) {
        setError("Paid signup is not open yet. Email hello@dgtldental.com.");
        setBusy(false);
        return;
      }
      if (result.needsBilling) {
        const portalResult = await api<{ url: string }>("/api/portal", { clinicId: clinic.clinic_id });
        window.location.href = portalResult.url;
        return;
      }
      if (result.url) window.location.href = result.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed.");
      setBusy(false);
    }
  }

  async function portal() {
    if (!clinic) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ url: string }>("/api/portal", { clinicId: clinic.clinic_id });
      window.location.href = result.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open billing.");
      setBusy(false);
    }
  }

  async function saveKnowledge(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!clinic) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    const clean = (value: FormDataEntryValue | null) => {
      const text = String(value || "").trim();
      return /^pending\b/i.test(text) ? "" : text;
    };
    const { error: updateError } = await practiceDb().from("clinics").update({
      name: clean(form.get("name")),
      phone: clean(form.get("phone")),
      address: clean(form.get("address")),
      office_hours: clean(form.get("hours")),
      services_offered: String(form.get("services") || "").split(",").map((item) => item.trim()).filter((item) => item && !/^pending\b/i.test(item)),
      insurance_accepted: String(form.get("insurance") || "").split(",").map((item) => item.trim()).filter((item) => item && !/^pending\b/i.test(item)),
      directions: clean(form.get("directions")),
      booking_note: clean(form.get("booking")),
      about: clean(form.get("about")),
      emergency_instructions: clean(form.get("emergency")),
      website_url: clean(form.get("website")),
      updated_at: new Date().toISOString(),
    }).eq("clinic_id", clinic.clinic_id);
    setBusy(false);
    if (updateError) setError(updateError.message);
    else {
      setNotice("Saved");
      setVersion((value) => value + 1);
    }
  }

  async function addQa(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!clinic) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const { error: insertError } = await practiceDb().from("custom_qa_pairs").insert({
      clinic_id: clinic.clinic_id,
      question: form.get("question"),
      answer: form.get("answer"),
    });
    if (insertError) setError(insertError.message);
    else {
      formElement.reset();
      setVersion((value) => value + 1);
    }
  }

  async function removeQa(id: string) {
    await practiceDb().from("custom_qa_pairs").delete().eq("id", id);
    setVersion((value) => value + 1);
  }

  async function logout() {
    await supabase.auth.signOut();
    navigate("/");
  }

  if (!clinic) {
    return <AppShell wide><p className="text-muted-foreground">Loading your office…</p></AppShell>;
  }

  const active = clinic.subscription_status === "trialing" || clinic.subscription_status === "active";

  return (
    <AppShell wide reserveBottom={tab === "knowledge"}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-light tracking-tight">{clinic.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">One location · {clinic.clinic_id}</p>
        </div>
        <Button variant="outline" onClick={logout}>Log out</Button>
      </div>
      {tab !== "knowledge" && error && <p className="mt-4 text-sm text-destructive">{error}</p>}
      {tab !== "knowledge" && notice && <p className="mt-4 text-sm text-primary">{notice}</p>}
      {clinic.billing_alert && <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm">{clinic.billing_alert}</p>}
      {!clinic.onboarding_complete && (
        <p className="mt-4 text-sm">Your knowledge base is still a placeholder. <Link className="text-primary" to="/onboarding">Finish setup</Link>.</p>
      )}

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <Stat label="Subscription" value={clinic.subscription_status || "incomplete"} detail={clinic.trial_ends_at ? `Trial ends ${new Date(clinic.trial_ends_at).toLocaleDateString()}` : "$99/month after trial"} />
        <Stat label="Messages this month" value={String(usage)} detail="Counted when the widget replies" />
        <Stat label="Leads" value={String(leads.length)} detail="Name, contact, and reason" />
      </div>

      <Tabs value={tab} onValueChange={setTab} className="mt-8">
        <TabsList>
          <TabsTrigger value="leads">Leads</TabsTrigger>
          <TabsTrigger value="chats">Chats</TabsTrigger>
          <TabsTrigger value="knowledge">Knowledge</TabsTrigger>
          <TabsTrigger value="install">Install</TabsTrigger>
          <TabsTrigger value="billing">Billing</TabsTrigger>
        </TabsList>

        <TabsContent value="leads" className="mt-4 space-y-3">
          {leads.length === 0 && <p className="text-sm text-muted-foreground">No call-back requests yet.</p>}
          {leads.map((lead) => (
            <article key={lead.id} className="rounded-xl border border-border p-4">
              <div className="flex justify-between gap-3 text-sm">
                <strong>{lead.visitor_name}</strong>
                <span className="text-muted-foreground">{new Date(lead.created_at).toLocaleString()}</span>
              </div>
              <p className="mt-1 text-sm">{lead.contact}</p>
              <p className="mt-2 text-sm text-muted-foreground">{lead.reason}</p>
              <p className="mt-2 text-xs uppercase tracking-wide text-muted-foreground">Email {lead.email_status}</p>
            </article>
          ))}
        </TabsContent>

        <TabsContent value="chats" className="mt-4 space-y-4">
          {sessions.length === 0 && <p className="text-sm text-muted-foreground">No widget conversations yet.</p>}
          {sessions.map(([id, turns]) => (
            <article key={id} className="rounded-xl border border-border p-4 space-y-2">
              {turns.map((turn) => (
                <div key={turn.id} className="text-sm">
                  <p><span className="text-muted-foreground">Visitor · </span>{turn.message_content}</p>
                  <p className="mt-1"><span className="text-muted-foreground">DGTL · </span>{turn.response_content}</p>
                </div>
              ))}
            </article>
          ))}
        </TabsContent>

        <TabsContent value="knowledge" className="mt-4">
          <form id="knowledge-form" onSubmit={saveKnowledge} className="space-y-3">
            <Field name="name" label="Practice name" defaultValue={shown(clinic.name)} placeholder="Lakeside Dental" />
            <Field name="phone" label="Phone" defaultValue={shown(clinic.phone)} placeholder="(737) 315-3818" />
            <Field name="address" label="Address" defaultValue={shown(clinic.address)} placeholder="Street, city, and ZIP" />
            <Field name="website" label="Website" defaultValue={shown(clinic.website_url)} placeholder="https://your-office.com" />
            <Area name="hours" label="Hours" defaultValue={shown(clinic.office_hours)} placeholder="Mon–Thu: 8 AM–5 PM" />
            <Area name="services" label="Services, comma separated" defaultValue={shownList(clinic.services_offered)} placeholder="Cleanings, crowns, implants" />
            <Area name="insurance" label="Insurance, comma separated" defaultValue={shownList(clinic.insurance_accepted)} placeholder="Delta Dental, Cigna" />
            <Area name="directions" label="Directions" defaultValue={shown(clinic.directions)} placeholder="How patients find the office" />
            <Area name="booking" label="How to book or ask for a call" defaultValue={shown(clinic.booking_note)} placeholder="Call the office to schedule" />
            <Area name="about" label="About" defaultValue={shown(clinic.about)} placeholder="A short description of the practice" />
            <Area name="emergency" label="What to say in an urgent case" defaultValue={shown(clinic.emergency_instructions)} placeholder="Call 911 for a medical emergency, or call the office" />
          </form>
          <form onSubmit={addQa} className="mt-8 space-y-3 border-t border-border pt-6">
            <h2 className="text-lg font-medium">Extra answers</h2>
            <Field name="question" label="Question visitors ask" />
            <Area name="answer" label="Answer, from your office only" />
            <Button type="submit" variant="outline">Add answer</Button>
          </form>
          <ul className="mt-4 space-y-2">
            {qa.map((pair) => (
              <li key={pair.id} className="rounded-xl border border-border p-3 text-sm">
                <p className="font-medium">{pair.question}</p>
                <p className="mt-1 text-muted-foreground">{pair.answer}</p>
                <button type="button" className="mt-2 text-xs text-destructive" onClick={() => removeQa(pair.id)}>Remove</button>
              </li>
            ))}
          </ul>
        </TabsContent>

        <TabsContent value="install" className="mt-4 space-y-3">
          <p className="text-sm text-muted-foreground">Paste this once, before the closing body tag on your site. It only answers while the trial or subscription is active.</p>
          <pre className="overflow-auto rounded-xl bg-secondary p-4 text-xs">{snippet}</pre>
          <Button type="button" variant="outline" onClick={() => navigator.clipboard.writeText(snippet)}>Copy snippet</Button>
          <p className="text-sm">
            <Link className="text-primary" to={`/widget-test?clinic=${clinic.clinic_id}`}>Open a test page with the widget</Link>
          </p>
        </TabsContent>

        <TabsContent value="billing" className="mt-4 space-y-3">
          <p className="text-sm">$99 per month for this location. 14-day free trial. No setup fee. Cancel anytime in the Stripe customer portal.</p>
          <p className="text-sm text-muted-foreground">Status: {clinic.subscription_status || "not started"}</p>
          {active || clinic.stripe_customer_id ? (
            <Button type="button" onClick={portal} disabled={busy}>Manage billing</Button>
          ) : null}
          {import.meta.env.VITE_CHECKOUT_MODE === "coming_soon" ? (
            <p className="text-sm">Paid signup is not open yet. Email <a className="text-primary" href="mailto:hello@dgtldental.com">hello@dgtldental.com</a>.</p>
          ) : !active && !["past_due", "unpaid", "paused"].includes(clinic.subscription_status || "") ? (
            <Button type="button" onClick={checkout} disabled={busy}>Start 14-day trial</Button>
          ) : null}
          {["past_due", "unpaid", "paused"].includes(clinic.subscription_status || "") && (
            <p className="text-sm">This location’s payment needs attention. Update the card in billing. A new trial is not started on top of that subscription.</p>
          )}
        </TabsContent>
      </Tabs>
      {tab === "knowledge" && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3 px-4 py-3">
            <p className={`text-sm ${error ? "text-destructive" : "text-muted-foreground"}`} role="status">
              {error || notice || "Edit any field, then save."}
            </p>
            <Button type="submit" form="knowledge-form" disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function shown(value: string | null | undefined): string {
  const text = (value || "").trim();
  if (!text || /^pending\b/i.test(text)) return "";
  return text;
}

function shownList(values: string[] | null | undefined): string {
  return (values || []).map((item) => shown(item)).filter(Boolean).join(", ");
}

function Stat({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-xl border border-border p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-light capitalize">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
    </div>
  );
}

function Field({ name, label, defaultValue = "", placeholder = "" }: { name: string; label: string; defaultValue?: string; placeholder?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} defaultValue={defaultValue} placeholder={placeholder} />
    </div>
  );
}

function Area({ name, label, defaultValue = "", placeholder = "" }: { name: string; label: string; defaultValue?: string; placeholder?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Textarea id={name} name={name} defaultValue={defaultValue} placeholder={placeholder} />
    </div>
  );
}
