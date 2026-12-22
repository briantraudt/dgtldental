import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import logo from "@/assets/dgtl-logo.png";
import toothIcon from "@/assets/tooth-icon.png";
import { useSession } from "@/lib/account";
import { supabase } from "@/integrations/supabase/client";
import { trackEvent } from "@/lib/tracking";
import "./ProductExperience.css";

const topics = [
  { label: "Office hours", question: "Hi! Are you open on Saturdays?", answer: "We're open Monday–Friday, 8 AM–5 PM. We're closed on weekends." },
  { label: "Paying a bill", question: "Thanks! How can I pay my bill?", answer: "Use your practice's secure billing page, if available, or call the office. Please don't share card details in chat." },
  { label: "Dental questions", question: "What happens during a routine cleaning?", answer: "A hygienist typically removes plaque and tartar, then polishes your teeth. Your dental team can explain what to expect." },
  { label: "Request a callback", question: "Can someone call me tomorrow?", answer: "Of course. I can help you request a callback from the office." },
] as const;
const sectionIds = ["conversations", "overview", "requests", "knowledge", "install"] as const;
type Phase = "question" | "typing" | "answer";

function ConversationDemo() {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("answer");
  const [paused, setPaused] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [visible, setVisible] = useState(() => !document.hidden);
  const log = useRef<HTMLDivElement>(null);
  const topic = topics[index];
  useEffect(() => {
    const visibility = () => setVisible(!document.hidden);
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const motion = () => { if (media.matches) { setPaused(true); setPhase("answer"); } };
    document.addEventListener("visibilitychange", visibility);
    media.addEventListener("change", motion);
    return () => { document.removeEventListener("visibilitychange", visibility); media.removeEventListener("change", motion); };
  }, []);
  useEffect(() => {
    if (paused || !visible) return;
    const timeout = window.setTimeout(() => {
      if (phase === "question") setPhase("typing");
      else if (phase === "typing") setPhase("answer");
      else { setIndex((value) => (value + 1) % topics.length); setPhase("question"); }
    }, phase === "question" ? 650 : phase === "typing" ? 1000 : Math.max(4200, topic.answer.length * 46));
    return () => window.clearTimeout(timeout);
  }, [index, phase, paused, visible, topic.answer.length]);
  useEffect(() => {
    if (log.current && log.current.scrollHeight > log.current.clientHeight) log.current.scrollTop = log.current.scrollHeight;
  }, [index, phase]);
  return (
    <section className="dashboard-section chat-section" id="panel-conversations" aria-labelledby="chat-title">
      <div className="demo-presence"><div className="demo-time"><time dateTime="19:42">7:42 PM</time><span>Office closed</span></div><div className="demo-online"><i aria-hidden="true" />DGTL available</div></div>
      <div className="conversation-stage"><div className="conversation-inner">
        <div className="conversation-header"><h3 id="chat-title">Patient conversation</h3><div className="playback" aria-label="Demo playback">
          <button type="button" aria-label={paused ? "Play conversation" : "Pause conversation"} onClick={() => { if (!paused) setPhase("answer"); setPaused(!paused); }}>{paused ? "Play" : "Pause"}</button>
          <button type="button" aria-label="Restart conversation" onClick={() => { setIndex(0); setPhase(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "answer" : "question"); setPaused(false); }}>Restart</button>
        </div></div>
        <div className="demo-topics" aria-label="Choose a sample conversation">{topics.map((item, i) => <button type="button" key={item.label} className="topic" aria-pressed={i === index} onClick={() => { setIndex(i); setPhase(paused ? "answer" : "question"); }}>{item.label}</button>)}</div>
        <div ref={log} id="conversation-log" className="conversation-log" role="log" aria-label="Scripted example conversation" aria-live="off" tabIndex={0}>
          <div className="chat-turn patient-turn" key={topic.label}><div><span className="speaker">Patient</span><p>{topic.question}</p></div></div>
          {phase !== "question" && <div className="chat-turn assistant-turn"><img src={toothIcon} alt="" /><div><span className="speaker">DGTL</span>{phase === "typing" ? <div className="typing-dots" aria-label="Typing"><i/><i/><i/></div> : <p>{topic.answer}</p>}</div></div>}
        </div>
        <div className="conversation-foot"><span>Sample conversation · No personal data</span></div>
      </div></div>
    </section>
  );
}

export default function ProductExperience() {
  const { session, ready } = useSession();
  const [returningAccount, setReturningAccount] = useState(() => { try { return localStorage.getItem("dgtl_home_has_account") === "true"; } catch { return false; } });
  const [activeSection, setActiveSection] = useState<string>("conversations");
  useEffect(() => {
    if (session?.user.id) {
      setReturningAccount(true);
      try { localStorage.setItem("dgtl_home_has_account", "true"); } catch { /* Storage optional. */ }
    }
  }, [session?.user.id]);
  const accountHref = session ? "/dashboard" : returningAccount ? "/login" : "/signup";
  const accountLabel = session ? "Dashboard" : returningAccount ? "Log in" : "Start free trial";
  const pricingHref = session ? "/dashboard" : "/signup";
  function trackTrialClick() { if (!session) void trackEvent("homepage_trial_click"); }
  async function logout() { await supabase.auth.signOut(); }
  useEffect(() => {
    let frame = 0;
    function sync() {
      frame = 0;
      const threshold = Math.min(150, window.innerHeight * 0.3);
      let active: string = sectionIds[0];
      for (const id of sectionIds) {
        const element = document.getElementById("panel-" + id);
        if (element && element.getBoundingClientRect().top <= threshold) active = id;
        else break;
      }
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4) active = "install";
      setActiveSection(active);
    }
    function queue() { if (!frame) frame = window.requestAnimationFrame(sync); }
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    window.addEventListener("hashchange", queue);
    queue();
    return () => { window.removeEventListener("scroll", queue); window.removeEventListener("resize", queue); window.removeEventListener("hashchange", queue); if (frame) window.cancelAnimationFrame(frame); };
  }, []);
  return <div className="dgtl-home" data-account-ready={ready}>
<a href="#main" className="skip">Skip to content</a>
<header className="header"><div className="frame navline header-clean">
<a href="#" aria-label="DGTL Dental homepage"><img className="original-logo" src={logo} alt="DGTL" /></a>
<nav className="header-cta" aria-label="Account"><Link className="main-action simple-trial" id="account-action" to={accountHref} onClick={trackTrialClick}>{accountLabel}</Link></nav>
</div></header>
<main className="frame" id="main">
<section className="intro intro-clean intro-single">
<div className="intro-message"><h1>Your front desk. <em>Always on.</em></h1></div>

</section>
<section className="workspace unified-workspace" id="product" aria-label="Interactive sample Office Dashboard">
<div className="app unified-app" id="practice">
  <aside className="app-side"><div className="dashboard-rail"><div className="app-practice"><img src={toothIcon} alt="" /><div><strong>Sample Practice</strong></div></div><nav className="app-nav" aria-label="Dashboard sections"><a className="app-tab" data-section="conversations" href="#panel-conversations" aria-current={activeSection === 'conversations' ? 'location' : undefined} onClick={() => setActiveSection('conversations')}>Patient chat</a><a className="app-tab" data-section="overview" href="#panel-overview" aria-current={activeSection === 'overview' ? 'location' : undefined} onClick={() => setActiveSection('overview')}>Overview</a><a className="app-tab" data-section="requests" href="#panel-requests" aria-current={activeSection === 'requests' ? 'location' : undefined} onClick={() => setActiveSection('requests')}>Callbacks</a><a className="app-tab" data-section="knowledge" href="#panel-knowledge" aria-current={activeSection === 'knowledge' ? 'location' : undefined} onClick={() => setActiveSection('knowledge')}>Office info</a><a className="app-tab" data-section="install" href="#panel-install" aria-current={activeSection === 'install' ? 'location' : undefined} onClick={() => setActiveSection('install')}>Installation</a></nav></div></aside>
  <div className="app-main">
    <div className="app-top"><h2 id="workspace-title">Office Dashboard</h2><span>Example workspace</span></div>
    <ConversationDemo />
    <section className="dashboard-section" id="panel-overview" aria-labelledby="heading-overview"><h3 className="section-title" id="heading-overview">Overview</h3><div className="metrics"><div className="metric"><p>Conversations</p><b>24</b><small>Example activity</small></div><div className="metric"><p>Callbacks</p><b>03</b><small>Follow up</small></div><div className="metric"><p>Office profile</p><b>Ready</b><small>Confirmed</small></div></div><div className="app-split"><div className="app-block"><h4>Needs your attention</h4><table className="table-list"><thead><tr><th>Request</th><th>Received</th></tr></thead><tbody><tr><td><strong>New patient inquiry</strong><small>Example callback</small></td><td>7:42 PM</td></tr><tr><td><strong>Office visit question</strong><small>Example callback</small></td><td>6:18 PM</td></tr><tr><td><strong>Insurance question</strong><small>Example callback</small></td><td>4:34 PM</td></tr></tbody></table><a className="small-link" href="#panel-requests">View all callbacks <span aria-hidden="true">→</span></a></div>
<div className="app-block"><h4>Assistant readiness</h4><div className="checks"><div className="check"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4 10-10"></path></svg>Office details reviewed</div><div className="check"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4 10-10"></path></svg>Callback workflow tested</div><div className="check"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4 10-10"></path></svg>Website widget detected</div></div><a className="small-link" href="#panel-install">Review installation <span aria-hidden="true">→</span></a></div></div></section>
<section className="dashboard-section" id="panel-requests" aria-labelledby="heading-requests"><h3 className="section-title" id="heading-requests">Callback requests</h3><p className="subtle">Example requests.</p><table className="table-list"><thead><tr><th>Request</th><th>Status</th></tr></thead><tbody><tr><td><strong>New patient inquiry</strong><small>7:42 PM · Website inquiry</small></td><td>Follow up</td></tr><tr><td><strong>Office visit question</strong><small>6:18 PM · Website inquiry</small></td><td>Follow up</td></tr><tr><td><strong>Insurance question</strong><small>4:34 PM · Website inquiry</small></td><td>Follow up</td></tr></tbody></table><p className="app-note">Avoid collecting unnecessary medical details.</p></section>
<section className="dashboard-section" id="panel-knowledge" aria-labelledby="heading-knowledge"><h3 className="section-title" id="heading-knowledge">Office information</h3><p className="subtle">Review your office details.</p><div className="fields"><div className="field"><strong>Practice name</strong><span>Sample Practice</span></div><div className="field"><strong>Office hours</strong><span>Monday–Friday, 8 AM–5 PM</span></div><div className="field"><strong>Services</strong><span>Cleanings and exams</span></div><div className="field"><strong>Insurance</strong><span>Confirm with the office</span></div></div><p className="app-note">Clinical questions go to a dental professional.</p></section>
<section className="dashboard-section" id="panel-install" aria-labelledby="heading-install"><h3 className="section-title" id="heading-install">Installation</h3><p className="subtle">Connect and verify your assistant.</p><div className="install-row"><div className="index">01</div><div><h4>Review office info</h4><p>Confirm published details.</p></div></div><div className="install-row"><div className="index">02</div><div><h4>Add the widget</h4><p>Share the snippet with your web team.</p><p className="snippet">Find your snippet in your account.</p></div></div><div className="install-row"><div className="index">03</div><div><h4>Test and verify</h4><p>Test the widget and callbacks.</p></div></div></section>

  </div>
</div>
</section>
<section className="benefits benefit-signals" aria-label="What DGTL does">
<div className="benefit"><div className="feature-art art-answer" aria-hidden="true"><span className="question-symbol">?</span><span className="answer-symbol">✓</span></div><div className="benefit-copy"><h3>Instant answers.</h3><p>Hours, directions and insurance.</p></div></div>
<div className="benefit"><div className="feature-art art-information" aria-hidden="true"><span className="information-sheet"><i></i><i></i><i></i></span><span className="information-check">✓</span></div><div className="benefit-copy"><h3>Your practice info.</h3><p>You review the answers.</p></div></div>
<div className="benefit"><div className="feature-art art-callback" aria-hidden="true"><span className="callback-phone"><i></i><i></i></span><span className="callback-wave wave-one"></span><span className="callback-wave wave-two"></span></div><div className="benefit-copy"><h3>Callback requests.</h3><p>Follow up with interested patients.</p></div></div>
</section>
<section className="pricing pricing-simple" id="pricing" aria-label="Pricing"><Link className="pricing-link" aria-label="Start your 14-day free trial, then $99 per location per month. Card required." to={pricingHref} onClick={trackTrialClick}><strong className="trial-label">14 days free.</strong><span className="price-terms">Then <b>$99</b> per location/month.</span><span className="card-required">Card required.</span></Link></section>
<footer className="footer"><a href="#" aria-label="DGTL homepage"><img src={logo} alt="DGTL" className="original-logo" /></a><div className="footer-links"><Link to="/ask">Dental Q&amp;A</Link><a href="mailto:hello@dgtldental.com">Contact</a><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link>{!session && <Link to="/login">Log in</Link>}{session && <button type="button" onClick={logout}>Log out</button>}</div></footer>
</main>
</div>;
}
