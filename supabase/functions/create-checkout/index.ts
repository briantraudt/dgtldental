import { serve } from "https://deno.land/std@0.190.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Replaced by the self-serve /api/checkout route ($99/month, 14-day trial, test keys only).
// The previous function hardcoded old price IDs and payment_method_types.
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  return new Response(
    JSON.stringify({ error: "Checkout moved. Start a trial at /signup." }),
    { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});
