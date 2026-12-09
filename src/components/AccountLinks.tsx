import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/lib/account";

export function AccountLinks({
  layout = "row",
  onNavigate,
}: {
  layout?: "row" | "stack";
  onNavigate?: () => void;
}) {
  const { session, ready } = useSession();
  if (!ready) {
    return <span className={layout === "row" ? "inline-block w-28" : "block h-24"} aria-hidden="true" />;
  }
  const className = layout === "stack"
    ? "w-full flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-secondary transition-colors text-left"
    : "text-sm transition-colors";

  async function logout() {
    onNavigate?.();
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  if (session) {
    return (
      <>
        <a href="/dashboard" onClick={onNavigate} className={`${className} ${layout === "row" ? "font-medium text-foreground hover:text-primary" : "text-foreground"}`}>
          Dashboard
        </a>
        <button type="button" onClick={logout} className={`${className} ${layout === "row" ? "text-muted-foreground hover:text-foreground" : "text-foreground"}`}>
          Log out
        </button>
      </>
    );
  }

  return (
    <>
      <a href="/signup" onClick={onNavigate} className={`${className} ${layout === "row" ? "font-medium text-primary hover:text-primary/80" : "text-primary"}`}>
        Start free trial
      </a>
      <a href="/login" onClick={onNavigate} className={`${className} ${layout === "row" ? "font-medium text-foreground hover:text-primary" : "text-foreground"}`}>
        Log in
      </a>
    </>
  );
}
