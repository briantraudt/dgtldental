import { Link, useLocation } from "react-router-dom";
import logo from "@/assets/dgtl-logo.png";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/lib/account";
import "./AccountExperience.css";

export function AppShell({
  children,
  wide = false,
  reserveBottom = false,
  document = false,
}: {
  children: React.ReactNode;
  wide?: boolean;
  reserveBottom?: boolean;
  document?: boolean;
}) {
  const { session, ready } = useSession();
  const { pathname } = useLocation();
  const accountPage = ["/signup", "/login", "/reset-password", "/billing/success"].includes(pathname);

  const workflowPage = ["/onboarding", "/dashboard", "/widget-test"].includes(pathname);

  async function logout() {
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  return (
    <div className={`dgtl-app dgtl-shell ${accountPage ? "dgtl-account-page" : ""} ${workflowPage ? "dgtl-workflow-page" : ""} ${pathname === "/onboarding" ? "dgtl-setup-page" : ""} ${reserveBottom ? "dgtl-reserve-bottom" : ""}`}>
      <a className="dgtl-skip" href="#app-main">Skip to content</a>
      <header className="dgtl-shell-header">
        <div className="dgtl-shell-nav">
          <Link to="/" aria-label="DGTL homepage" className="dgtl-shell-brand"><img src={logo} alt="DGTL" /></Link>
          <nav aria-label="Navigation" className="dgtl-shell-links">
            {!accountPage && !workflowPage && <Link to="/ask" className="dgtl-shell-ask">Dental Q&amp;A</Link>}
            {ready && session && pathname !== "/dashboard" && <Link className="dgtl-shell-cta" to="/dashboard">Dashboard</Link>}
            {ready && !session && pathname !== "/login" && <Link to="/login">Log in</Link>}
            {ready && !session && !accountPage && !workflowPage && pathname !== "/signup" && <Link className="dgtl-shell-cta" to="/signup">Free trial<span aria-hidden="true" className="dgtl-shell-arrow" /></Link>}
          </nav>
        </div>
      </header>
      <main id="app-main" className={`dgtl-shell-main ${wide ? "dgtl-shell-wide" : ""} ${document ? "dgtl-shell-document" : ""}`}>{children}</main>
      <footer className="dgtl-shell-footer">
        <div className="dgtl-shell-footer-inner">
          {!accountPage && !workflowPage && <Link to="/" aria-label="DGTL homepage" className="dgtl-shell-brand"><img src={logo} alt="DGTL" /></Link>}
          <nav aria-label="Footer">
            {!accountPage && !workflowPage && <Link to="/ask">Dental Q&amp;A</Link>}
            <Link to="/privacy">Privacy</Link>
            <Link to="/terms">Terms</Link>
            <a href="mailto:hello@dgtldental.com">Contact</a>
            {session && <button type="button" onClick={logout}>Log out</button>}
          </nav>
          {!accountPage && !workflowPage && <p>© Good Business HQ LLC</p>}
        </div>
      </footer>
    </div>
  );
}

export function DraftBanner() {
  return (
    <p className="dgtl-draft-notice mb-6 border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      Draft for legal review. This is not final legal advice. Good Business HQ LLC should have a lawyer review it before relying on it.
    </p>
  );
}
