import { useState } from "react";
import { Link } from "react-router-dom";
import logo from "@/assets/dgtl-logo.png";
import toothIcon from "@/assets/tooth-icon.png";
import { useSession } from "@/lib/account";
import { supabase } from "@/integrations/supabase/client";
import { trackEvent } from "@/lib/tracking";
import "./ProductExperience.css";

const topics = [
  { label: "Office hours", question: "Hi! Are you open on Saturdays?", answer: "We're open Monday–Friday, 8 AM–5 PM. We're closed on weekends." },
  { label: "Pay a bill", question: "How can I pay my bill?", answer: "Use your practice's secure billing page, if available, or call the office. Please don't share card details in chat." },
  { label: "Dental question", question: "What happens during a routine cleaning?", answer: "A hygienist typically removes plaque and tartar, then polishes your teeth. Your dental team can explain what to expect." },
  { label: "Request callback", question: "Can someone call me tomorrow?", answer: "Of course. I can help you request a callback from the office." },
] as const;

const requests = [
  { title: "New patient inquiry", time: "7:42 PM" },
  { title: "Office visit question", time: "6:18 PM" },
  { title: "Insurance question", time: "4:34 PM" },
];

function Arrow({ down = false }: { down?: boolean }) {
  return <span aria-hidden="true" className={down ? "dgtl-arrow dgtl-arrow-down" : "dgtl-arrow"} />;
}

export function ConversationDemo() {
  const [index, setIndex] = useState(0);
  const topic = topics[index];
  return (
    <section className="patient-demo" id="product" aria-labelledby="demo-title">
      <div className="demo-top">
        <div className="demo-identity">
          <img className="demo-mark" src={toothIcon} alt="" />
          <div><h2 id="demo-title">Sample Practice</h2><p>Patient front desk</p></div>
        </div>
        <span className="demo-label">Interactive demo</span>
      </div>
      <div className="availability">
        <div className="availability-office"><span className="availability-dot" aria-hidden="true" /><div><strong>Office closed</strong><span>7:42 PM</span></div></div>
        <div className="availability-dgtl"><span className="availability-dot" aria-hidden="true" /><div><strong>DGTL available</strong><span>After hours</span></div></div>
      </div>
      <div className="demo-conversation" role="region" aria-label="Sample conversation" aria-live="polite">
        <div className="demo-message patient-message">
          <div className="message-speaker"><span>Patient</span><time dateTime="19:42">7:42 PM</time></div>
          <p>{topic.question}</p>
        </div>
        <div className="demo-message assistant-message">
          <div className="message-speaker"><img src={toothIcon} alt="" /><span>DGTL</span><span className="answer-status">Replied</span></div>
          <p>{topic.answer}</p>
        </div>
      </div>
      <div className="demo-controls">
        <p>Try a patient question</p>
        <div className="demo-topics" aria-label="Select a sample question">
          {topics.map(({ label }, i) => (
            <button type="button" key={label} aria-pressed={i === index} onClick={() => setIndex(i)}>
              <span>{label}</span><Arrow />
            </button>
          ))}
        </div>
        <small>Scripted example. No personal information collected.</small>
      </div>
    </section>
  );
}

function OfficePreview() {
  const [view, setView] = useState<"requests" | "information">("requests");
  return (
    <section className="office-section" id="office" aria-labelledby="office-heading">
      <div className="office-copy">
        <h2 id="office-heading">Your office.<br /> Your control.</h2>
        <p>See who needs a follow-up and keep your assistant's answers aligned with your practice.</p>
        <ul className="office-list">
          <li>Review callback requests</li>
          <li>Update your office information</li>
          <li>Verify your website installation</li>
        </ul>
      </div>
      <div className="office-preview" aria-label="Example office workspace">
        <div className="office-top">
          <div><h3>Practice workspace</h3><span>Sample Practice</span></div>
          <span className="office-ready"><i aria-hidden="true" /> Ready</span>
        </div>
        <div className="office-metrics" aria-label="Example activity">
          <div><span>Conversations</span><strong>24</strong></div>
          <div><span>Callbacks</span><strong>03</strong></div>
        </div>
        <div className="office-tabs" aria-label="Choose workspace view">
          <button type="button" aria-pressed={view === "requests"} onClick={() => setView("requests")}>Callbacks</button>
          <button type="button" aria-pressed={view === "information"} onClick={() => setView("information")}>Office info</button>
        </div>
        <div className="office-panel" aria-live="polite">
          <div className="office-columns"><span>{view === "requests" ? "Request" : "Practice detail"}</span><span>Status</span></div>
          {view === "requests" ? requests.map(({ title, time }) => (
            <div className="office-row" key={title}><div><strong>{title}</strong><small>{time} · Website inquiry</small></div><span className="row-attention">Follow up</span></div>
          )) : (
            <>
              <div className="office-row"><div><strong>Office hours</strong><small>Mon–Fri, 8 AM–5 PM</small></div><span>Reviewed</span></div>
              <div className="office-row"><div><strong>Services</strong><small>Cleanings and exams</small></div><span>Reviewed</span></div>
              <div className="office-row"><div><strong>Insurance</strong><small>Confirm with the office</small></div><span>Reviewed</span></div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

const steps = [
  { title: "Review office details", description: "Confirm hours, services and your practice information." },
  { title: "Add your website widget", description: "Copy your installation snippet or share it with your web team." },
  { title: "Test and go live", description: "Verify the assistant and callback workflow before using it with patients." },
];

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
          <nav className="desktop-nav" aria-label="Main navigation"><a href="#product">Product</a><a href="#how-it-works">How it works</a><a href="#pricing">Pricing</a></nav>
          <nav className="header-actions" aria-label="Account">
            {!session && <Link to="/login" className="login-link">Log in</Link>}
            <Link className="button primary header-trial" id="account-action" to={signupHref} onClick={trackTrialClick}>{session ? "Dashboard" : "Free trial"}<Arrow /></Link>
          </nav>
        </div>
      </header>
      <main id="main">
        <section className="hero frame" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="hero-kicker">AI website assistant for dental practices</p>
            <h1 id="hero-title">Your front desk.<br /><em>Always on.</em></h1>
            <p className="hero-description">Answer patient questions and capture callback requests, even after hours.</p>
            <div className="hero-actions">
              <Link to={signupHref} className="button primary" onClick={trackTrialClick}>{signupLabel}<Arrow /></Link>
              <a className="demo-link" href="#product">Try the demo <Arrow down /></a>
            </div>
            <p className="hero-terms"><strong>14 days free</strong><span aria-hidden="true">/</span> $99 per location, per month after trial</p>
          </div>
          <ConversationDemo />
        </section>
        <section className="benefits frame" aria-label="What DGTL does">
          <div className="benefit"><h3>Answers.</h3><p>Hours, directions, insurance and everyday patient questions.</p></div>
          <div className="benefit"><h3>Callbacks.</h3><p>Capture patient requests for your office to follow up.</p></div>
          <div className="benefit"><h3>Office knowledge.</h3><p>Review and manage the practice information your assistant uses.</p></div>
        </section>
        <div className="office-wrap"><div className="frame"><OfficePreview /></div></div>
        <section className="setup frame" id="how-it-works" aria-labelledby="setup-title">
          <div className="section-heading"><h2 id="setup-title">From signup<br /> to your website.</h2></div>
          <ol className="setup-grid">
            {steps.map((step, i) => (
              <li className="setup-step" key={step.title}>
                <span className="step-number" aria-hidden="true">0{i + 1}</span>
                <div><h3>{step.title}</h3><p>{step.description}</p></div>
              </li>
            ))}
          </ol>
        </section>
        <section className="frame pricing-wrap" id="pricing" aria-labelledby="pricing-title">
          <div className="pricing">
            <div className="pricing-offer"><h2 id="pricing-title">14 days free.</h2><p className="price-detail">No setup fee. Card required.<br />Cancel before the trial ends.</p></div>
            <div className="pricing-rate"><Link className="price-terms" to={signupHref} onClick={trackTrialClick}><strong>$99</strong><span>per location / month<br />after trial</span></Link><Link className="button pricing-button" to={signupHref} onClick={trackTrialClick}>{signupLabel}<Arrow /></Link></div>
          </div>
        </section>
      </main>
      <footer className="frame site-footer">
        <Link to="/" className="brand" aria-label="DGTL homepage"><img src={logo} alt="DGTL" /></Link>
        <nav aria-label="Footer"><Link to="/ask">Dental Q&amp;A</Link><a href="mailto:hello@dgtldental.com">Contact</a><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link>{!session ? <Link to="/login">Log in</Link> : <button type="button" onClick={logout}>Log out</button>}</nav>
      </footer>
    </div>
  );
}
