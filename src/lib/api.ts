import { supabase } from "@/integrations/supabase/client";

export async function api<T = Record<string, unknown>>(path: string, body?: unknown): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const response = await fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body ?? {}),
  });
  const json = await response.json().catch(() => null);
  if (!json || typeof json !== "object") throw new Error("The service returned an unexpected response. Please try again.");
  if (!response.ok) {
    throw new Error(json.error || "Request failed");
  }
  return json as T;
}
