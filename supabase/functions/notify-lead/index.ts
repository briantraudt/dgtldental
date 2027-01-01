import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { callbackNotification, isDGTLCallbackFrom, callbackIdempotencyKey } from "../_shared/callback-notification.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const admin = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } },
  );

  let leadId = "";
  try {
    const body = await req.json();
    leadId = typeof body.leadId === "string" ? body.leadId : "";
    if (!leadId) throw new Error("Missing lead.");

    const { data: lead, error } = await admin
      .from("visitor_leads")
      .select("id, clinic_id, email_status, created_at")
      .eq("id", leadId)
      .maybeSingle();

    if (error || !lead) throw new Error("Lead not found.");
    if (lead.email_status !== "pending") {
      return new Response(JSON.stringify({ ok: true, skipped: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const ageMs = Date.now() - new Date(lead.created_at).getTime();
    if (ageMs > 15 * 60 * 1000) throw new Error("Lead is too old to email.");

    const { data: clinic } = await admin
      .from("clinics")
      .select("email")
      .eq("clinic_id", lead.clinic_id)
      .maybeSingle();

    if (!clinic?.email?.trim()) throw new Error("Practice email is missing.");

    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!resendKey) throw new Error("RESEND_API_KEY is not set");
    const resendFrom = Deno.env.get("RESEND_FROM");
    if (!isDGTLCallbackFrom(resendFrom)) throw new Error("DGTL callback sender is not configured");

    let emailResponse;
    try {
      emailResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": await callbackIdempotencyKey(lead.id, clinic.email),
        },
        body: JSON.stringify({
          from: resendFrom,
          to: [clinic.email.trim()],
          ...callbackNotification,
        }),
      });
    } catch {
      throw new Error("Email provider request failed");
    }

    if (!emailResponse.ok) {
      throw new Error(`Email provider returned ${emailResponse.status}`);
    }

    await admin.from("visitor_leads").update({ email_status: "sent", email_error: null }).eq("id", lead.id);

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    // Provider/DB exceptions may contain private details; return fixed messages only.
    const detail = error instanceof Error ? error.message : "";
    const known = ["Missing lead.", "Lead not found.", "Lead is too old to email.", "Practice email is missing.", "RESEND_API_KEY is not set", "DGTL callback sender is not configured", "Email provider request failed"];
    const message = known.includes(detail) || /^Email provider returned [1-5][0-9]{2}$/.test(detail) ? detail : "Could not send email.";
    if (leadId) {
      await admin.from("visitor_leads").update({ email_status: "failed", email_error: message.slice(0, 300) }).eq("id", leadId).eq("email_status", "pending");
    }
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
