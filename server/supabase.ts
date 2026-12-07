import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Env } from "./env.js";

export function anonClient(env: Env): SupabaseClient {
  if (!env.supabaseAnonKey) {
    throw new Error("SUPABASE_ANON_KEY is not set");
  }
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function userClient(env: Env, accessToken: string): SupabaseClient {
  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

export async function requireUser(env: Env, authorization: string | undefined) {
  const token = (authorization || "").replace(/^Bearer\s+/i, "").trim();
  if (!token || token === env.supabaseAnonKey) return null;
  const supabase = anonClient(env);
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return { token, user: data.user, db: userClient(env, token) };
}

export async function rpc(env: Env, fn: string, args: Record<string, unknown>) {
  const { data, error } = await anonClient(env).rpc(fn, args);
  if (error) {
    const message = error.message || "Database error";
    if (/unauthorized/i.test(message)) {
      throw new Error("Server is missing BILLING_WRITER_SECRET or it does not match the database.");
    }
    throw new Error(message);
  }
  return data;
}
