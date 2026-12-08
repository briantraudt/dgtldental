import { supabase } from "@/integrations/supabase/client";

type Result = { data: unknown; error: { message: string } | null };

type Filter = {
  eq: (column: string, value: unknown) => Filter;
  order: (column: string, options: { ascending: boolean }) => Filter;
  limit: (count: number) => Filter;
  maybeSingle: () => Promise<Result>;
  then: Promise<Result>["then"];
};

type Table = {
  select: (columns: string) => Filter;
  update: (values: Record<string, unknown>) => Filter;
  insert: (values: Record<string, unknown>) => Filter;
  delete: () => Filter;
};

// The generated Database type predates the self-serve columns. Queries stay
// scoped by the signed-in user's row level security policies.
export function practiceDb(): { from: (table: string) => Table } {
  return supabase as unknown as { from: (table: string) => Table };
}
