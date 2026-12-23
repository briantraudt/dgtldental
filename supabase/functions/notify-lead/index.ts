import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { callbackNotification } from "../_shared/callback-notification.ts";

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

    if (!clinic?.email) throw new Error("Practice email is missing.");

    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!resendKey) throw new Error("RESEND_API_KEY is not set");

    let emailResponse;
    try {
      emailResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "DGTL Dental <noreply@goodbusinesshq.com>",
          to: [clinic.email],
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
    const message = error instanceof Error ? error.message : "Could not send email.";
    if (leadId) {
      await admin.from("visitor_leads").update({ email_status: "failed", email_error: message.slice(0, 300) }).eq("id", leadId).eq("email_status", "pending");
    }
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
