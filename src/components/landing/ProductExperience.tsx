import { useEffect, useRef, useState } from "react";
import { ArrowUp, RotateCcw } from "lucide-react";
import { Link } from "react-router-dom";
import logo from "@/assets/dgtl-logo.png";
import toothIcon from "@/assets/tooth-icon.png";
import { useSession } from "@/lib/account";
import { supabase } from "@/integrations/supabase/client";
import { trackEvent } from "@/lib/tracking";
import "./ProductExperience.css";

type DemoMessage = { role: "user" | "assistant"; content: string };
const QUESTION_LIMIT = 500;

export function ConversationDemo({ trackInteraction = false }: { trackInteraction?: boolean } = {}) {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<DemoMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const requestRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => requestRef.current?.abort(), []);
  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, busy, error]);

  async function send(event?: React.FormEvent) {
    event?.preventDefault();
    const value = question.trim();
    if (!value || requestRef.current) return;
    const controller = new AbortController();
    requestRef.current = controller;
    const previous = messages.slice(-6);
    setMessages([...previous, { role: "user", content: value }]);
    setQuestion("");
    setError("");
    setBusy(true);
    if (trackInteraction) void trackEvent("homepage_demo_message");
    try {
      const response = await fetch("/api/demo/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: value, history: previous }),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (!response.ok || typeof data?.reply !== "string" || !data.reply.trim()) {
        throw new Error(typeof data?.error === "string" ? data.error : "The assistant couldn't answer. Please try again.");
      }
      setMessages([...previous, { role: "user", content: value }, { role: "assistant", content: data.reply }]);
      if (trackInteraction && data.source === "ai") void trackEvent("homepage_demo_answer");
    } catch (err) {
      if (controller.signal.aborted) return;
      setMessages(previous);
      setQuestion(value);
      setError(err instanceof Error ? err.message : "The assistant couldn't answer. Please try again.");
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setBusy(false);
      }
    }
  }

  function reset() {
    requestRef.current?.abort();
    requestRef.current = null;
    setMessages([]);
    setQuestion("");
    setError("");
    setBusy(false);
    inputRef.current?.focus();
  }

  return (
    <section className="patient-demo" id="product" aria-label="Try the DGTL AI assistant">
      <div className="demo-header">
        <div className="demo-identity"><div className="demo-mark" aria-hidden="true"><img src={toothIcon} alt="" /></div><div><h2>Try the AI assistant</h2><p>Sample dental practice</p></div></div>
        {messages.length > 0 && <button className="demo-reset" type="button" onClick={reset} aria-label="Start a new conversation" title="New conversation"><RotateCcw size={17} strokeWidth={1.7} aria-hidden="true" /></button>}
      </div>
      <div ref={scrollRef} className="demo-messages" role="log" aria-label="Demo conversation" aria-live="polite">
        <div className="demo-message assistant"><p>Hi! How can I help? Ask me about our hours, insurance or services.</p></div>
        {messages.map((message, index) => <div key={index} className={`demo-message ${message.role}`}><span className="demo-sr-only">{message.role === "assistant" ? "DGTL: " : "You: "}</span><p>{message.content}</p></div>)}
        {busy && <div className="demo-message assistant demo-thinking" role="status"><span className="demo-dot" aria-hidden="true" />Thinking…</div>}
      </div>
      <div className="demo-composer-area">
        {error && <p className="demo-error" role="alert">{error}</p>}
        <form className="demo-composer" onSubmit={send}>
          <textarea ref={inputRef} aria-label="Ask a patient question" placeholder="Ask a question…" rows={2} value={question} maxLength={QUESTION_LIMIT} disabled={busy} onChange={event => setQuestion(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }} />
          <button type="submit" className="demo-send" disabled={busy || !question.trim()} aria-label={busy ? "Waiting for response" : "Send question"}><ArrowUp size={21} strokeWidth={2} aria-hidden="true" /></button>
        </form>
        <p className="demo-disclaimer">Demo only. Please don’t share personal or health details.</p>
      </div>
    </section>
  );
}

export default function ProductExperience() {
  const { session, ready } = useSession();
  const signupHref = session ? "/dashboard" : "/signup";
  const signupLabel = session ? "Open dashboard" : "Start free trial";
  function trackTrialClick() { if (!session) void trackEvent("homepage_trial_click"); }
  async function logout() { await supabase.auth.signOut(); }

  return (
    <div className="dgtl-home" data-account-ready={ready}>
      <a href="#main" className="skip">Skip to content</a>
      <header className="frame navline">
        <Link to="/" aria-label="DGTL Dental homepage" className="brand"><img src={logo} alt="DGTL" /></Link>
        <nav aria-label="Account" className="header-actions">
          {session ? <Link id="account-action" to="/dashboard">Dashboard</Link> : <Link id="account-action" to="/login">Log in</Link>}
        </nav>
      </header>
      <main id="main" className="home-main frame">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <h1 id="hero-title">Fewer routine calls. More time for patients.</h1>
            <p className="hero-description">Automatically answer routine patient questions and collect callback requests on your dental website, 24/7.</p>
            <div className="hero-actions" id="pricing">
              <Link className="primary-action" to={signupHref} onClick={trackTrialClick}>{signupLabel}</Link>
              {!session && <div className="hero-terms"><p>14 days free, then $99/month per location.</p><p>No setup fee. Card required. Cancel before trial ends.</p></div>}
            </div>
          </div>
          <ConversationDemo trackInteraction />
        </section>
        <p className="setup-line" id="how-it-works">Import your practice info. Review it. Add DGTL to your website.</p>
      </main>
      <footer className="frame site-footer">
        <nav aria-label="Footer"><Link to="/ask">Dental Q&amp;A</Link><a href="mailto:hello@dgtldental.com">Contact</a><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link>{session && <button type="button" onClick={logout}>Log out</button>}</nav>
      </footer>
    </div>
  );
}
