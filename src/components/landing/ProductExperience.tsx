import { useState } from "react";
import { Link } from "react-router-dom";
import logo from "@/assets/dgtl-logo.png";
import { useSession } from "@/lib/account";
import { supabase } from "@/integrations/supabase/client";
import { trackEvent } from "@/lib/tracking";
import "./ProductExperience.css";

const topics = [
  { label: "Office hours", question: "Are you open on Saturdays?", answer: "We're open Monday–Friday, 8 AM–5 PM. We're closed on weekends." },
  { label: "Pay a bill", question: "How can I pay my bill?", answer: "Use your practice's secure billing page, if available, or call the office. Please don't share card details in chat." },
  { label: "Dental question", question: "What happens during a routine cleaning?", answer: "A hygienist typically removes plaque and tartar, then polishes your teeth. Your dental team can explain what to expect." },
  { label: "Request callback", question: "Can someone call me tomorrow?", answer: "Of course. I can help you request a callback from the office." },
] as const;

export function ConversationDemo() {
  const [index, setIndex] = useState(0);
  const topic = topics[index];

  return (
    <section className="patient-demo" id="product" aria-labelledby="demo-title">
      <div className="demo-heading">
        <h2 id="demo-title">Try the assistant</h2>
        <span>Sample conversation</span>
      </div>
      <div className="demo-conversation" role="region" aria-label="Sample conversation" aria-live="polite">
        <div className="patient-message">
          <span className="message-speaker">Patient</span>
          <p>{topic.question}</p>
        </div>
        <div className="assistant-message">
          <span className="message-speaker">DGTL</span>
          <p>{topic.answer}</p>
        </div>
      </div>
      <div className="demo-controls">
        <label htmlFor="demo-topic">Try another question</label>
        <select id="demo-topic" value={index} onChange={(event) => setIndex(Number(event.target.value))}>
          {topics.map(({ label }, i) => <option key={label} value={i}>{label}</option>)}
        </select>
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
      <header className="site-header">
        <div className="frame navline">
          <Link to="/" aria-label="DGTL Dental homepage" className="brand"><img src={logo} alt="DGTL" /></Link>
          <nav aria-label="Main navigation" className="header-actions">
            <a className="desktop-link" href="#how-it-works">How it works</a>
            {session ? <Link id="account-action" to="/dashboard">Dashboard</Link> : <Link id="account-action" to="/login">Log in</Link>}
          </nav>
        </div>
      </header>
      <main id="main">
        <section className="hero frame" aria-labelledby="hero-title">
          <div className="hero-copy">
            <h1 id="hero-title">A front desk that never closes.</h1>
            <p className="hero-description">An AI assistant for your dental website that answers patient questions and takes callback requests, day or night.</p>
            <div className="hero-actions" id="pricing">
              <Link className="primary-action" to={signupHref} onClick={trackTrialClick}>{signupLabel}</Link>
              {!session && <p className="hero-terms">14 days free, then $99/month per location.</p>}
            </div>
          </div>
          <ConversationDemo />
        </section>
        <section className="setup frame" id="how-it-works" aria-labelledby="setup-title">
          <div className="setup-intro">
            <h2 id="setup-title">Made for your practice.</h2>
            <p>Let DGTL handle everyday questions while your team takes care of patients.</p>
          </div>
          <ol className="setup-steps">
            <li><h3>Review your practice details</h3><p>Make sure your hours, services and office information are correct.</p></li>
            <li><h3>Add DGTL to your website</h3><p>Copy the installation snippet or share it with your web team.</p></li>
            <li><h3>Stay in control</h3><p>Test the assistant and follow up on patient requests in your dashboard.</p></li>
          </ol>
        </section>
        {!session && (
          <section className="frame bottom-trial" aria-label="Trial details">
            <div>
              <h2>Give it a try.</h2>
              <p>No setup fee. Card required. Cancel before your 14-day trial ends to avoid a charge.</p>
            </div>
            <Link className="primary-action" to={signupHref} onClick={trackTrialClick}>{signupLabel}</Link>
          </section>
        )}
      </main>
      <footer className="frame site-footer">
        <span>DGTL Dental</span>
        <nav aria-label="Footer"><Link to="/ask">Dental Q&amp;A</Link><a href="mailto:hello@dgtldental.com">Contact</a><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link>{session && <button type="button" onClick={logout}>Log out</button>}</nav>
      </footer>
    </div>
  );
}
