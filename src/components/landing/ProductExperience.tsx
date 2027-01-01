import { useState } from "react";
import { Link } from "react-router-dom";
import logo from "@/assets/dgtl-logo.png";
import { useSession } from "@/lib/account";
import { supabase } from "@/integrations/supabase/client";
import { trackEvent } from "@/lib/tracking";
import "./ProductExperience.css";

const topics = [
  { question: "Can I schedule a visit?", answer: "I can help you request a callback. Leave your name and a phone number or email, and our team can help you schedule." },
  { question: "Are you open on Saturdays?", answer: "We're open Monday–Friday, 8 AM–5 PM. We're closed on weekends." },
  { question: "Do you accept my insurance?", answer: "I can help with insurance plans listed by our office. Please contact the team to confirm your specific coverage." },
  { question: "How can I pay my bill?", answer: "Use your practice's secure billing page, if available, or call the office. Please don't share card details in chat." },
  { question: "What is a routine cleaning?", answer: "A hygienist typically removes plaque and tartar, then polishes your teeth. Your dental team can explain what to expect." },
] as const;

export function ConversationDemo({ trackInteraction = false }: { trackInteraction?: boolean } = {}) {
  const [index, setIndex] = useState(0);

  return (
    <section className="patient-demo" id="product" aria-label="Interactive sample conversation">
      <label className="demo-label" htmlFor="demo-topic">Try a sample patient question</label>
      <select id="demo-topic" value={index} onChange={(event) => { setIndex(Number(event.target.value)); if (trackInteraction) void trackEvent("homepage_demo_select"); }}>
        {topics.map(({ question }, i) => <option key={question} value={i}>{question}</option>)}
      </select>
      <div className="demo-answer" role="region" aria-label="Sample answer" aria-live="polite">
        <span>DGTL</span>
        <p>{topics[index].answer}</p>
        {index === 0 && <p className="demo-handoff">Callback requests appear in your dashboard.</p>}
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
            <h1 id="hero-title">Your dental front desk, 24/7.</h1>
            <p className="hero-description">AI answers routine questions about your practice and captures callback requests on your website.</p>
            <div className="hero-actions" id="pricing">
              <Link className="primary-action" to={signupHref} onClick={trackTrialClick}>{signupLabel}</Link>
              {!session && <div className="hero-terms"><p>14 days free, then $99/month per location.</p><p>No setup fee. Card required. Cancel before trial ends.</p></div>}
            </div>
          </div>
          <ConversationDemo trackInteraction />
        </section>
        <p className="setup-line" id="how-it-works">Import your website info. Review it. Add one snippet.</p>
      </main>
      <footer className="frame site-footer">
        <nav aria-label="Footer"><Link to="/ask">Dental Q&amp;A</Link><a href="mailto:hello@dgtldental.com">Contact</a><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link>{session && <button type="button" onClick={logout}>Log out</button>}</nav>
      </footer>
    </div>
  );
}
