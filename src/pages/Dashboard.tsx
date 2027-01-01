import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { AutoGrowTextarea, CountedInput } from "@/components/TextFields";
import { FIELD_LIMITS } from "../../server/field-limits.ts";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { api } from "@/lib/api";
import { CoverageMeter } from "@/components/CoverageMeter";
import { HoursGrid } from "@/components/HoursGrid";
import { OfficeSections } from "@/components/OfficeSections";
import { issueFor, issueSummary, officeIssues } from "@/lib/office-fields";
import { hoursTextFromWeek, weekFromHoursText, type HourDay } from "../../server/practice-hours.ts";
import { emptyProfile, profileFromUnknown, type OfficeProfile } from "@/lib/office-profile";
import { practiceDb } from "@/lib/practice-db";
import { checkoutOutcome, checkoutResumeRequested, type CheckoutResponse } from "@/lib/checkout-recovery";
import { trackSignupFunnel } from "@/lib/tracking";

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
  setup?: { live?: boolean; grandfathered?: boolean } | null;
  profile?: unknown;
  stripe_customer_id: string | null;
};

type Lead = { id: string; visitor_name: string; contact: string; reason: string; created_at: string; email_status: string };
type Message = { id: string; session_id: string | null; message_content: string; response_content: string; created_at: string };
type Qa = { id: string; question: string; answer: string };

export default function Dashboard() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const resumeCheckout = checkoutResumeRequested(params.get("checkout"));
  const [clinic, setClinic] = useState<Clinic | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [qa, setQa] = useState<Qa[]>([]);
  const [usage, setUsage] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const defaultTab = resumeCheckout ? "billing" : "leads";
  const installRequested = params.get("tab") === "install";
  const [tab, setTab] = useState(() => !resumeCheckout && installRequested ? "install" : defaultTab);
  const [loadError, setLoadError] = useState("");
  const [installBusy, setInstallBusy] = useState("");
  const [week, setWeek] = useState<HourDay[]>(() => weekFromHoursText(""));
  const [profile, setProfile] = useState<OfficeProfile>(() => emptyProfile());
  const [previewQuestion, setPreviewQuestion] = useState("Are you open on Saturday?");
  const [previewReply, setPreviewReply] = useState("");
  const [installNote, setInstallNote] = useState("");
  const [form, setForm] = useState({
    name: "",
    phone: "",
    address: "",
    website: "",
    hours: "",
    services: "",
    insurance: "",
    directions: "",
    booking: "",
    about: "",
    emergency: "",
  });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        navigate("/login");
        return;
      }
      const db = practiceDb();
    const { data: row, error: clinicError } = await db
      .from("clinics")
      .select("*")
      .eq("user_id", data.session.user.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (cancelled) return;
    if (clinicError || !row) { setLoadError(clinicError ? "Could not load your practice. Please retry." : "No practice is linked to this account. Contact support."); return; }
    setLoadError("");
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
    setForm({
      name: shown(clinicRow.name),
      phone: shown(clinicRow.phone),
      address: shown(clinicRow.address),
      website: shown(clinicRow.website_url),
      hours: shown(clinicRow.office_hours),
      services: shownList(clinicRow.services_offered),
      insurance: shownList(clinicRow.insurance_accepted),
      directions: shown(clinicRow.directions),
      booking: shown(clinicRow.booking_note),
      about: shown(clinicRow.about),
      emergency: shown(clinicRow.emergency_instructions),
    });
    setWeek(weekFromHoursText(shown(clinicRow.office_hours)));
    const loadedProfile = profileFromUnknown(clinicRow.profile);
    if (!loadedProfile.emergency.instructions) loadedProfile.emergency.instructions = shown(clinicRow.emergency_instructions);
    setProfile(loadedProfile);
    setLeads((leadRes.data || []) as Lead[]);
    setMessages((messageRes.data || []) as Message[]);
    setUsage(Number((usageRes.data as { message_count?: number } | null)?.message_count || 0));
    setQa((qaRes.data || []) as Qa[]);
    }
    void load().catch(() => { if (!cancelled) setLoadError("Could not load your practice. Please retry."); });
    return () => {
      cancelled = true;
    };
  }, [navigate, version]);

  useEffect(() => {
    if (resumeCheckout) setTab("billing");
    else if (installRequested) setTab("install");
  }, [resumeCheckout, installRequested]);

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
      void trackSignupFunnel("checkout_retry_started");
      const result = checkoutOutcome(await api<CheckoutResponse>("/api/checkout", { clinicId: clinic.clinic_id }));
      if (result.kind === "unavailable") {
        void trackSignupFunnel("checkout_retry_unavailable");
        setError("Paid signup is not open yet. Email hello@dgtldental.com.");
        setBusy(false);
        return;
      }
      if (result.kind === "billing") {
        const portalResult = await api<{ url: string }>("/api/portal", { clinicId: clinic.clinic_id });
        window.location.href = portalResult.url;
        return;
      }
      if (result.kind === "redirect") {
        await trackSignupFunnel("checkout_retry_redirect");
        window.location.href = result.url;
        return;
      }
      if (result.kind === "active") {
        setNotice("Your trial or subscription is already active. Refreshing your billing status.");
        setVersion((current) => current + 1);
        setBusy(false);
        return;
      }
      throw new Error("Checkout could not open. Please try again.");
    } catch (err) {
      void trackSignupFunnel("checkout_retry_failed");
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

  async function saveKnowledge(event: React.FormEvent<HTMLFormElement> | null, live: boolean) {
    event?.preventDefault();
    if (!clinic) return;
    const services = form.services.split(",").map((item) => item.trim()).filter((item) => item && !/^pending\b/i.test(item));
    const issues = officeIssues({
      name: form.name,
      phone: form.phone,
      address: form.address,
      hours: form.hours,
      services,
    });
    if (live && !["active", "trialing"].includes(clinic.subscription_status || "")) { setError("Complete billing before activating your chat."); return; }
    if (live && issues.length > 0) {
      setError(issueSummary(issues.length));
      return;
    }
    setBusy(true);
    setError("");
    const clean = (value: string) => (/^pending\b/i.test(value.trim()) ? "" : value.trim());
    const update: Record<string, unknown> = {
      name: clean(form.name),
      phone: clean(form.phone),
      address: clean(form.address),
      office_hours: clean(form.hours),
      services_offered: services,
      insurance_accepted: form.insurance.split(",").map((item) => item.trim()).filter((item) => item && !/^pending\b/i.test(item)),
      directions: clean(form.directions),
      booking_note: clean(form.booking),
      about: clean(form.about),
      emergency_instructions: clean(form.emergency),
      website_url: clean(form.website),
      profile,
      updated_at: new Date().toISOString(),
    };
    if (profile.emergency.instructions.trim()) update.emergency_instructions = profile.emergency.instructions.trim();
    if (!form.booking.trim() && (profile.booking.method || profile.booking.url || profile.booking.cancelNote)) {
      update.booking_note = [profile.booking.method, profile.booking.url, profile.booking.cancelNote].filter(Boolean).join(". ");
    }
    if (!live && issues.length > 0) update.onboarding_complete = false;
    const { error: updateError } = await practiceDb().from("clinics").update(update).eq("clinic_id", clinic.clinic_id);
    if (updateError) {
      setBusy(false);
      setError(updateError.message);
      return;
    }
    if (live) {
      const { error: liveError } = await (supabase as unknown as {
        rpc: (fn: string, args: { p_clinic_id: string }) => Promise<{ error: { message: string } | null }>;
      }).rpc("set_practice_live", { p_clinic_id: clinic.clinic_id });
      if (liveError) {
        setBusy(false);
        setError(liveError.message || "Could not turn the chat on.");
        return;
      }
    }
    setBusy(false);
    setNotice(live ? "Saved. Your chat can go live." : "Saved");
    setVersion((value) => value + 1);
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

  async function saveSuggestion(question: string) {
    if (!clinic) return;
    const { error: insertError } = await practiceDb().from("custom_qa_pairs").insert({
      clinic_id: clinic.clinic_id,
      question,
      answer: `Please call us at ${form.phone || "the office"} and we will help with that.`,
    });
    if (insertError) setError(insertError.message);
    else {
      setNotice("Saved");
      setVersion((value) => value + 1);
    }
  }

  async function previewChat() {
    if (installBusy || !previewQuestion.trim()) return;
    setInstallBusy("preview"); setInstallNote(""); setPreviewReply("");
    try {
      const result = await api<{ reply: string }>("/api/self-service", { action: "preview-chat", message: previewQuestion });
      setPreviewReply(result.reply);
    } catch (err) {
      setInstallNote(err instanceof Error ? err.message : "Preview failed.");
    } finally { setInstallBusy(""); }
  }

  async function checkInstall() {
    if (installBusy) return;
    setInstallBusy("check"); setInstallNote("");
    try {
      const result = await api<{ installed: boolean }>("/api/self-service", { action: "install-check" });
      setInstallNote(result.installed ? "The chat script was found on your website." : "The chat script was not found on your website yet.");
    } catch (err) {
      setInstallNote(err instanceof Error ? err.message : "Could not check the website.");
    } finally { setInstallBusy(""); }
  }

  async function sendTestLead() {
    if (!clinic || installBusy) return;
    setInstallBusy("lead"); setInstallNote("");
    try {
      const result = await api<{ email: string }>("/api/widget/lead", {
        clinicId: clinic.clinic_id,
        name: "DGTL test",
        contact: clinic.email,
        reason: "Test request from the dashboard",
      });
      setInstallNote(result.email === "sent" ? "Test lead email sent." : `Test lead saved. Email: ${result.email}`);
    } catch (err) {
      setInstallNote(err instanceof Error ? err.message : "Could not send a test lead.");
    } finally { setInstallBusy(""); }
  }

  async function sendReminder() {
    if (installBusy) return;
    setInstallBusy("reminder"); setInstallNote("");
    try {
      const result = await api<{ email: string }>("/api/self-service", { action: "setup-reminder" });
      setInstallNote(result.email === "sent" ? "Setup reminder emailed." : "Could not email the reminder.");
    } catch (err) {
      setInstallNote(err instanceof Error ? err.message : "Could not email the reminder.");
    } finally { setInstallBusy(""); }
  }

  async function logout() {
    await supabase.auth.signOut();
    navigate("/");
  }

  if (!clinic) {
    return <AppShell><h1>Your practice</h1>{loadError ? <><p className="mt-4 text-destructive" role="alert">{loadError}</p><div className="mt-4 flex flex-wrap gap-3"><Button onClick={() => { setLoadError(""); setVersion(value => value + 1); }}>Try again</Button><a href="mailto:hello@dgtldental.com" className="text-primary self-center">Contact support</a></div></> : <p className="mt-4 text-muted-foreground" role="status">Loading your office…</p>}</AppShell>;
  }

  const active = clinic.subscription_status === "trialing" || clinic.subscription_status === "active";
  const unanswered = [...new Map(messages.filter((message) => /don't have|do not have|not on file/i.test(message.response_content)).map((message) => [message.message_content, message])).values()].slice(0, 8);
  const knowledgeIssues = officeIssues({
    name: form.name,
    phone: form.phone,
    address: form.address,
    hours: form.hours,
    services: form.services.split(",").map((item) => item.trim()).filter(Boolean),
  });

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
      {!active && resumeCheckout && <p className="mt-4 rounded-xl border border-border bg-secondary px-4 py-3 text-sm">Your account is saved. Finish checkout from Billing to start your trial; your widget stays off until your trial or subscription is active.</p>}
      {clinic.billing_alert && <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm">{clinic.billing_alert}</p>}
      {leads.some((lead) => lead.email_status === "failed") && (
        <p className="mt-4 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">A call-back email failed to send. Check the lead addresses and try Send a test lead.</p>
      )}
      {clinic.setup?.grandfathered && knowledgeIssues.length > 0 && (
        <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          Your chat is still on from before this update. Finish {knowledgeIssues.length} required {knowledgeIssues.length === 1 ? "item" : "items"} ({knowledgeIssues.map((issue) => issue.field).join(", ")}) so it answers from a complete office profile. Nothing already saved was removed.
        </p>
      )}
      {clinic.setup && clinic.setup.live !== true && (
        <p className="mt-4 rounded-xl border border-border bg-secondary px-4 py-3 text-sm">
          Your chat stays off until the required fields are filled and you choose Save and go live.
        </p>
      )}
      {!clinic.onboarding_complete && (
        <p className="mt-4 text-sm">Your knowledge base is still a placeholder. <Link className="text-primary" to="/onboarding">Finish setup</Link>.</p>
      )}

      {tab === "knowledge" && <div className="mt-6">
        <CoverageMeter input={{
          name: form.name,
          phone: form.phone,
          address: form.address,
          hours: form.hours,
          services: form.services.split(",").map((item) => item.trim()).filter(Boolean),
          insurance: form.insurance.split(",").map((item) => item.trim()).filter(Boolean),
          directions: form.directions,
          bookingNote: form.booking,
          about: form.about,
          profile,
        }} />
      </div>}
      {(tab === "leads" || tab === "chats") && <div className="dgtl-practice-metrics mt-6 grid sm:grid-cols-3">
        <Stat label="Subscription" value={clinic.subscription_status || "incomplete"} detail={clinic.trial_ends_at ? `Trial ends ${new Date(clinic.trial_ends_at).toLocaleDateString()}` : "$99/month after trial"} />
        <Stat label="Messages this month" value={String(usage)} detail="Counted when the widget replies" />
        <Stat label="Leads" value={String(leads.length)} detail="Name, contact, and reason" />
      </div>}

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
          <div className="rounded-xl border border-border p-4 space-y-2">
            <h2 className="text-lg font-medium">Questions the chat couldn't answer</h2>
            {unanswered.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
            {unanswered.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 text-sm">
                <p className="min-w-0 flex-1 whitespace-pre-wrap break-words">{item.message_content}</p>
                <Button type="button" variant="outline" onClick={() => saveSuggestion(item.message_content)}>Save a suggested answer</Button>
              </div>
            ))}
          </div>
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
          {knowledgeIssues.length > 0 && (
            <p className="mb-4 rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive" role="alert">
              {issueSummary(knowledgeIssues.length)}
            </p>
          )}
          <form id="knowledge-form" onSubmit={(event) => saveKnowledge(event, false)} className="space-y-3">
            <Field name="name" label="Practice name" maxLength={FIELD_LIMITS.name} required error={issueFor(knowledgeIssues, "name")} value={form.name} onChange={(name) => setForm({ ...form, name })} placeholder="Lakeside Dental" />
            <Field name="phone" label="Phone" maxLength={FIELD_LIMITS.phone} required error={issueFor(knowledgeIssues, "phone")} value={form.phone} onChange={(phone) => setForm({ ...form, phone })} placeholder="(737) 315-3818" />
            <Field name="address" label="Address" maxLength={FIELD_LIMITS.address} required error={issueFor(knowledgeIssues, "address")} value={form.address} onChange={(address) => setForm({ ...form, address })} placeholder="Street, city, and ZIP" />
            <Field name="website" label="Website" maxLength={FIELD_LIMITS.website} value={form.website} onChange={(website) => setForm({ ...form, website })} placeholder="https://your-office.com" />
            <HoursGrid week={week} onChange={(nextWeek) => { setWeek(nextWeek); setForm({ ...form, hours: hoursTextFromWeek(nextWeek) }); }} />
            {issueFor(knowledgeIssues, "hours") && <p className="text-sm text-destructive">{issueFor(knowledgeIssues, "hours")}</p>}
            <Area name="services" label="Services, comma separated" maxLength={FIELD_LIMITS.services} required error={issueFor(knowledgeIssues, "services")} value={form.services} onChange={(services) => setForm({ ...form, services })} placeholder="Cleanings, crowns, implants" />
            <Area name="insurance" label="Insurance, comma separated" maxLength={FIELD_LIMITS.insurance} value={form.insurance} onChange={(insurance) => setForm({ ...form, insurance })} placeholder="Delta Dental, Cigna" />
            <Area name="directions" label="Directions" maxLength={FIELD_LIMITS.directions} value={form.directions} onChange={(directions) => setForm({ ...form, directions })} placeholder="How patients find the office" />
            <Area name="booking" label="How to book or ask for a call" maxLength={FIELD_LIMITS.booking} value={form.booking} onChange={(booking) => setForm({ ...form, booking })} placeholder="Call the office to schedule" />
            <Area name="about" label="About" maxLength={FIELD_LIMITS.about} value={form.about} onChange={(about) => setForm({ ...form, about })} placeholder="A short description of the practice" />
            <OfficeSections profile={profile} onChange={setProfile} />
            <Area name="emergency" label="What to say in an urgent case" maxLength={FIELD_LIMITS.emergency} value={form.emergency} onChange={(emergency) => setForm({ ...form, emergency })} placeholder="Call 911 for a medical emergency, or call the office" />
          </form>
          <form onSubmit={addQa} className="mt-8 space-y-3 border-t border-border pt-6">
            <h2 className="text-lg font-medium">Extra answers</h2>
            <Field name="question" label="Question visitors ask" maxLength={FIELD_LIMITS.question} />
            <Area name="answer" label="Answer, from your office only" maxLength={FIELD_LIMITS.answer} />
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

        <TabsContent value="install" className="mt-5 install-flow">
          <h2 className="text-xl font-medium">Test and install DGTL</h2>
          <p className="mt-2 text-sm text-muted-foreground">Make sure the chat works for your practice, then add it to your website.</p>
          {(!active || !clinic.onboarding_complete || (clinic.setup && !clinic.setup.live)) ? (
            <div className="install-section space-y-3"><p className="text-sm">{!active ? "Complete billing to start your trial." : "Finish practice setup before installing the chat."}</p><Link className="text-primary underline" to={!active ? "/dashboard?checkout=resume" : "/onboarding"}>{!active ? "Review billing" : "Finish setup"}</Link></div>
          ) : <>
            <section className="install-section space-y-3">
              <h2>Test your assistant</h2>
              <Label htmlFor="preview-question">Ask a patient question</Label>
              <div className="flex flex-wrap gap-2">
                <CountedInput id="preview-question" className="min-w-0 flex-1" maxLength={FIELD_LIMITS.preview} value={previewQuestion} onChange={(event) => setPreviewQuestion(event.target.value)} />
                <Button type="button" disabled={Boolean(installBusy) || !previewQuestion.trim()} onClick={previewChat}>{installBusy === "preview" ? "Checking…" : "Test answer"}</Button>
              </div>
              {previewReply && <p className="text-sm whitespace-pre-wrap" role="status">{previewReply}</p>}
              <div className="install-buttons"><Link className="text-primary underline text-sm" to={`/widget-test?clinic=${encodeURIComponent(clinic.clinic_id)}`}>Try the live widget</Link><Button type="button" variant="outline" disabled={Boolean(installBusy)} onClick={sendTestLead}>{installBusy === "lead" ? "Sending…" : "Send a test lead"}</Button></div>
            </section>
            <section className="install-section space-y-3">
              <h2>Add to your website</h2>
              <p className="text-sm text-muted-foreground">Paste this code once, just before the closing body tag. You can also send it to your website manager.</p>
              <pre className="p-4 text-xs">{snippet}</pre>
              <div className="install-buttons">
                <Button type="button" onClick={async () => { try { await navigator.clipboard.writeText(snippet); setInstallNote("Code copied."); } catch { setInstallNote("Copy the code manually from the box above."); } }}>Copy code</Button>
                <Button type="button" variant="outline" disabled={Boolean(installBusy)} onClick={checkInstall}>{installBusy === "check" ? "Checking…" : "Check my website"}</Button>
                <Button type="button" variant="outline" disabled={Boolean(installBusy)} onClick={sendReminder}>{installBusy === "reminder" ? "Sending…" : "Email setup reminder"}</Button>
              </div>
            </section>
          </>}
          {installNote && <p className="mt-4 text-sm" role="status">{installNote}</p>}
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
        <div className="dgtl-actionbar fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-3 px-4 py-3">
            <p className={`text-sm ${error ? "text-destructive" : "text-muted-foreground"}`} role="status">
              {error || notice || "Edit any field, then save."}
            </p>
            <div className="flex items-center gap-2">
              <Button type="submit" form="knowledge-form" variant="outline" disabled={busy}>{busy ? "Saving…" : "Save draft"}</Button>
              <Button type="button" onClick={() => saveKnowledge(null, true)} disabled={busy || knowledgeIssues.length > 0}>{busy ? "Saving…" : "Save and go live"}</Button>
            </div>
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

function Field({
  name,
  label,
  value,
  onChange,
  placeholder = "",
  required = false,
  error = "",
  maxLength,
}: {
  name: string;
  label: string;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  error?: string;
  maxLength: number;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}{required && <span className="text-destructive"> *</span>}</Label>
      <CountedInput id={name} name={name} maxLength={maxLength} value={value} onChange={onChange ? (event) => onChange(event.target.value) : undefined} placeholder={placeholder} aria-invalid={Boolean(error)} className={error ? "border-destructive" : ""} />
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

function Area({
  name,
  label,
  value,
  onChange,
  placeholder = "",
  required = false,
  error = "",
  maxLength,
}: {
  name: string;
  label: string;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  error?: string;
  maxLength: number;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}{required && <span className="text-destructive"> *</span>}</Label>
      <AutoGrowTextarea id={name} name={name} maxLength={maxLength} value={value} onChange={onChange ? (event) => onChange(event.target.value) : undefined} placeholder={placeholder} aria-invalid={Boolean(error)} className={error ? "border-destructive" : ""} />
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

