import { Link } from "react-router-dom";
import toothIcon from "@/assets/tooth-icon.png";
import { AccountLinks } from "@/components/AccountLinks";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/lib/account";

export function AppShell({
  children,
  wide = false,
  reserveBottom = false,
}: {
  children: React.ReactNode;
  wide?: boolean;
  reserveBottom?: boolean;
}) {
  const { session } = useSession();
  const width = wide ? "max-w-5xl" : "max-w-xl";

  async function logout() {
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  return (
    <div className={`min-h-screen bg-background text-foreground flex flex-col ${reserveBottom ? "pb-24" : ""}`}>
      <header className="border-b border-border">
        <div className={`${width} mx-auto px-4 h-14 flex items-center justify-between gap-4`}>
          <Link to="/" className="flex items-center gap-2">
            <img src={toothIcon} alt="" className="h-7 w-7" />
            <span className="font-medium tracking-tight">DGTL</span>
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link to="/ask" className="text-muted-foreground hover:text-foreground">Dental Q&A</Link>
            <AccountLinks />
          </nav>
        </div>
      </header>
      <main className={`${width} mx-auto px-4 py-8 w-full flex-1`}>{children}</main>
      <footer className="border-t border-border py-6 text-center text-sm text-muted-foreground">
        <nav className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
          <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
          <Link to="/terms" className="hover:text-foreground">Terms</Link>
          <a href="mailto:hello@dgtldental.com" className="hover:text-foreground">Contact</a>
          {session && (
            <button type="button" onClick={logout} className="hover:text-foreground">Log out</button>
          )}
        </nav>
        <p className="mt-2">© Good Business HQ LLC</p>
      </footer>
    </div>
  );
}

export function DraftBanner() {
  return (
    <p className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      Draft for legal review. This is not final legal advice. Good Business HQ LLC should have a lawyer review it before relying on it.
    </p>
  );
}
