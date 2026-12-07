import { Link } from "react-router-dom";
import toothIcon from "@/assets/tooth-icon.png";

export function AppShell({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  const width = wide ? "max-w-5xl" : "max-w-xl";
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="border-b border-border">
        <div className={`${width} mx-auto px-4 h-14 flex items-center justify-between gap-4`}>
          <Link to="/" className="flex items-center gap-2">
            <img src={toothIcon} alt="" className="h-7 w-7" />
            <span className="font-medium tracking-tight">DGTL</span>
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link to="/ask" className="text-muted-foreground hover:text-foreground">Dental Q&A</Link>
            <Link to="/signup" className="text-primary font-medium">Free trial</Link>
            <Link to="/dashboard" className="text-muted-foreground hover:text-foreground">Dashboard</Link>
          </nav>
        </div>
      </header>
      <main className={`${width} mx-auto px-4 py-8 w-full flex-1`}>{children}</main>
      <footer className="border-t border-border py-6 text-center text-sm text-muted-foreground">
        <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
        <span className="mx-2">·</span>
        <Link to="/terms" className="hover:text-foreground">Terms</Link>
        <p className="mt-2">DGTL is a product of Good Business HQ LLC</p>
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
