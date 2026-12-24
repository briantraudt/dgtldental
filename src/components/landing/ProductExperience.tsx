import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowRight, Check, Clock3, MessageCircle, PhoneCall, CreditCard, ClipboardList, Settings2, Code2, CircleHelp } from "lucide-react";
import logo from "@/assets/dgtl-logo.png";
import toothIcon from "@/assets/tooth-icon.png";
import { useSession } from "@/lib/account";
import { supabase } from "@/integrations/supabase/client";
import { trackEvent } from "@/lib/tracking";
import "./ProductExperience.css";

const topics = [
  { label: "Office hours", icon: Clock3, question: "Hi! Are you open on Saturdays?", answer: "We're open Monday–Friday, 8 AM–5 PM. We're closed on weekends." },
  { label: "Pay a bill", icon: CreditCard, question: "How can I pay my bill?", answer: "Use your practice's secure billing page, if available, or call the office. Please don't share card details in chat." },
  { label: "Dental question", icon: CircleHelp, question: "What happens during a routine cleaning?", answer: "A hygienist typically removes plaque and tartar, then polishes your teeth. Your dental team can explain what to expect." },
  { label: "Request callback", icon: PhoneCall, question: "Can someone call me tomorrow?", answer: "Of course. I can help you request a callback from the office." },
] as const;

const requests = [
  { title: "New patient inquiry", time: "7:42 PM" },
  { title: "Office visit question", time: "6:18 PM" },
  { title: "Insurance question", time: "4:34 PM" },
];

function ConversationDemo() {
  const [index, setIndex] = useState(0);
  const topic = topics[index];
  return (
    <section className="patient-demo" id="product" aria-labelledby="demo-title">
      <div className="demo-top">
        <div className="demo-identity">
          <div className="demo-avatar"><img src={toothIcon} alt="" /></div>
          <div><h2 id="demo-title">Sample Practice</h2><span className="demo-online"><i />Assistant online</span></div>
        </div>
        <span className="demo-label"><span className="demo-label-full">Interactive demo</span><span className="demo-label-short">Demo</span></span>
      </div>
      <div className="demo-conversation" role="region" aria-label="Sample conversation" aria-live="polite">
        <div className="demo-context"><Clock3 size={14} aria-hidden="true" /> 7:42 PM · Office closed</div>
        <div className="demo-message patient-message">
          <span className="message-speaker">Patient</span>
          <p>{topic.question}</p>
        </div>
        <div className="demo-message assistant-message">
          <span className="message-speaker"><img src={toothIcon} alt="" /> DGTL</span>
          <p>{topic.answer}</p>
        </div>
      </div>
      <div className="demo-controls">
        <p>Try a patient question</p>
        <div className="demo-topics" aria-label="Select a sample question">
          {topics.map(({ label, icon: Icon }, i) => (
            <button type="button" key={label} aria-pressed={i === index} onClick={() => setIndex(i)}>
              <Icon size={17} strokeWidth={1.8} aria-hidden="true" /><span>{label}</span>
            </button>
          ))}
        </div>
        <small>Scripted example · No personal information collected</small>
      </div>
    </section>
  );
}

function OfficePreview() {
  const [view, setView] = useState<"requests" | "information">("requests");
  return (
    <section className="office-section" id="office" aria-labelledby="office-heading">
      <div className="office-copy">
        <h2 id="office-heading">Your office.<br />Your control.</h2>
        <p>See who needs a follow-up and keep your assistant's answers aligned with your practice.</p>
        <div className="office-list">
          <span><Check size={17} /> Review callback requests</span>
          <span><Check size={17} /> Update your office information</span>
          <span><Check size={17} /> Verify your website installation</span>
        </div>
      </div>
      <div className="office-preview" aria-label="Example office workspace">
        <div className="office-top">
          <div><h3>Practice workspace</h3><span>Example activity</span></div>
          <span className="office-ready"><i /> Ready</span>
        </div>
        <div className="office-metrics">
          <div><span>Conversations</span><strong>24</strong></div>
          <div><span>Callbacks</span><strong>03</strong></div>
        </div>
        <div className="office-tabs" aria-label="Choose workspace view">
          <button type="button" aria-pressed={view === "requests"} onClick={() => setView("requests")}><ClipboardList size={16} /> Callbacks</button>
          <button type="button" aria-pressed={view === "information"} onClick={() => setView("information")}><Settings2 size={16} /> Office info</button>
        </div>
        <div className="office-panel" aria-live="polite">
          {view === "requests" ? requests.map(({ title, time }) => (
            <div className="office-row" key={title}><div><strong>{title}</strong><small>{time} · Website inquiry</small></div><span>Follow up</span></div>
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
            <Link className="button primary header-trial" id="account-action" to={signupHref} onClick={trackTrialClick}>{session ? "Dashboard" : "Free trial"}<ArrowRight size={15} aria-hidden="true" /></Link>
          </nav>
        </div>
      </header>
      <main id="main">
        <section className="hero frame" aria-labelledby="hero-title">
          <div className="hero-copy">
            <div className="hero-kicker"><i /> AI website assistant for dental practices</div>
            <h1 id="hero-title">Your front desk.<br /><em>Always on.</em></h1>
            <p className="hero-description">Answer patient questions and capture callback requests, even after hours.</p>
            <div className="hero-actions">
              <Link to={signupHref} className="button primary" onClick={trackTrialClick}>{signupLabel}<ArrowRight size={19} aria-hidden="true" /></Link>
              <a className="demo-link" href="#product">Try the demo <ArrowDown size={15} aria-hidden="true" /></a>
            </div>
            <p className="hero-terms"><strong>14 days free</strong><span aria-hidden="true">·</span> $99/location per month after trial</p>
          </div>
          <ConversationDemo />
        </section>
        <section className="benefits frame" aria-label="What DGTL does">
          <div className="benefit"><div className="benefit-icon"><MessageCircle aria-hidden="true" /></div><div><h3>Instant answers.</h3><p>Hours, directions, insurance and everyday questions.</p></div></div>
          <div className="benefit"><div className="benefit-icon"><PhoneCall aria-hidden="true" /></div><div><h3>Never miss an inquiry.</h3><p>Capture callback requests for your office to follow up.</p></div></div>
          <div className="benefit"><div className="benefit-icon"><Settings2 aria-hidden="true" /></div><div><h3>Built for your practice.</h3><p>Review and manage the information your assistant uses.</p></div></div>
        </section>
        <div className="office-wrap"><div className="frame"><OfficePreview /></div></div>
        <section className="setup frame" id="how-it-works" aria-labelledby="setup-title">
          <div className="section-heading"><h2 id="setup-title">From signup to your website.</h2><p>Set up your assistant in three steps.</p></div>
          <div className="setup-grid">
            <div className="setup-step"><div className="step-icon"><Settings2 size={24} /></div><h3>Review office details</h3><p>Confirm hours, services and your practice information.</p></div>
            <div className="setup-step"><div className="step-icon"><Code2 size={24} /></div><h3>Add your website widget</h3><p>Copy your installation snippet or share it with your web team.</p></div>
            <div className="setup-step"><div className="step-icon"><Check size={24} /></div><h3>Test and go live</h3><p>Verify the assistant and callback workflow before using it with patients.</p></div>
          </div>
        </section>
        <section className="frame pricing-wrap" id="pricing" aria-labelledby="pricing-title">
          <div className="pricing">
            <div><h2 id="pricing-title">14 days free.</h2><Link className="price-terms" to={signupHref} onClick={trackTrialClick}><strong>$99</strong> <span>/ location / month after trial</span></Link><p className="price-detail">No setup fee. Card required. Cancel before the trial ends.</p></div>
            <Link className="button pricing-button" to={signupHref} onClick={trackTrialClick}>{signupLabel}<ArrowRight size={19} aria-hidden="true" /></Link>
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
