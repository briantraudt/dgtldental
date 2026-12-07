import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function clinicIdFrom(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 12) || "office";
  const suffix = Math.floor(1000 + Math.random() * 9000);
  return `${slug}-${suffix}`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Use POST." }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const fullName = String(body.fullName || "").trim().slice(0, 80);
    const practiceName = String(body.practiceName || "").trim().slice(0, 120);
    const phone = String(body.phone || "").trim().slice(0, 40);

    if (!email.includes("@") || email.length > 160) {
      throw new Error("Enter a valid email address.");
    }
    if (password.length < 8) throw new Error("Use a password of at least 8 characters.");
    if (fullName.length < 2) throw new Error("Enter your name.");
    if (practiceName.length < 2) throw new Error("Enter the practice name.");
    if (phone.replace(/\D/g, "").length < 7) throw new Error("Enter the office phone number.");

    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } },
    );

    const created = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, practice_name: practiceName },
    });

    if (created.error || !created.data.user) {
      const message = created.error?.message || "Could not create the account.";
      const status = /already|registered|exists/i.test(message) ? 409 : 400;
      return new Response(JSON.stringify({ error: status === 409 ? "An account with that email already exists. Log in instead." : message }), {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userId = created.data.user.id;
    let clinicId = clinicIdFrom(practiceName);
    let inserted = null;
    let insertError = null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const result = await admin.from("clinics").insert({
        clinic_id: clinicId,
        user_id: userId,
        name: practiceName,
        email,
        phone,
        address: "Pending — add your address during setup",
        office_hours: "Pending — add your hours during setup",
        services_offered: [],
        insurance_accepted: [],
        emergency_instructions: "If this is a medical emergency, call 911. For an urgent dental problem, call the office.",
        subscription_status: "incomplete",
        onboarding_complete: false,
      }).select("clinic_id").single();
      inserted = result.data;
      insertError = result.error;
      if (!insertError) break;
      clinicId = clinicIdFrom(practiceName);
    }

    if (insertError || !inserted) {
      await admin.auth.admin.deleteUser(userId);
      throw new Error(insertError?.message || "Could not create the practice.");
    }

    return new Response(JSON.stringify({ clinicId: inserted.clinic_id }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create the account.";
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
