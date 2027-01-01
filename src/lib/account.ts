import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { practiceDb } from "@/lib/practice-db";

export function useSession() {
  const [state, setState] = useState<{ ready: boolean; session: Session | null }>({ ready: false, session: null });

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setState({ ready: true, session: data.session });
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setState({ ready: true, session: next });
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return state;
}

export function passwordResetRedirect(): string {
  if (typeof window !== "undefined" && window.location.hostname.endsWith("dgtldental.com")) {
    return "https://www.dgtldental.com/reset-password";
  }
  return `${window.location.origin}/reset-password`;
}

export async function pathAfterLogin(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) return "/login";
  const { data: clinic, error } = await practiceDb()
    .from("clinics")
    .select("onboarding_complete,subscription_status")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const row = clinic as { onboarding_complete?: boolean; subscription_status?: string | null } | null;
  if (row?.subscription_status === "incomplete") return "/dashboard?checkout=resume";
  if (error || !row) return "/dashboard";
  if (!["active", "trialing"].includes(row.subscription_status || "")) return "/dashboard?checkout=resume";
  if (!row.onboarding_complete) return "/onboarding";
  return "/dashboard";
}
