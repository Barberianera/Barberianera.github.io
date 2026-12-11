import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = { "Content-Type": "application/json" };

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "POST required" }), { status: 405, headers: corsHeaders });
  }

  const cronSecret = Deno.env.get("REMINDER_CRON_SECRET");
  if (!cronSecret || request.headers.get("x-cron-secret") !== cronSecret) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const fromEmail = Deno.env.get("REMINDER_FROM_EMAIL");
  if (!supabaseUrl || !serviceRoleKey || !resendKey || !fromEmail) {
    return new Response(JSON.stringify({ error: "Missing server configuration" }), { status: 500, headers: corsHeaders });
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });

  // Run hourly. A two-hour window avoids missing reminders if a scheduled run is delayed.
  const now = Date.now();
  const from = new Date(now + 23 * 60 * 60 * 1000).toISOString();
  const to = new Date(now + 25 * 60 * 60 * 1000).toISOString();
  const { data: appointments, error } = await admin
    .from("appointments")
    .select("id,customer_id,service_name,starts_at,price_tnd")
    .eq("status", "confirmed")
    .is("reminder_sent_at", null)
    .gte("starts_at", from)
    .lt("starts_at", to)
    .limit(100);

  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: corsHeaders });

  const results: Array<{ appointmentId: string; sent: boolean; reason?: string }> = [];
  for (const appointment of appointments || []) {
    const { data: userResult, error: userError } = await admin.auth.admin.getUserById(appointment.customer_id);
    const email = userResult?.user?.email;
    if (userError || !email) {
      results.push({ appointmentId: appointment.id, sent: false, reason: "Customer email unavailable" });
      continue;
    }

    const { data: profile } = await admin
      .from("profiles")
      .select("full_name")
      .eq("id", appointment.customer_id)
      .maybeSingle();

    const when = new Intl.DateTimeFormat("fr-TN", {
      timeZone: "Africa/Tunis", dateStyle: "full", timeStyle: "short"
    }).format(new Date(appointment.starts_at));
    const customerName = profile?.full_name || "Client";
    const html = `<div style="font-family:Arial,sans-serif;color:#222;max-width:560px;margin:auto">
      <h2>Barberia Nera — rappel de rendez-vous</h2>
      <p>Bonjour ${escapeHtml(customerName)},</p>
      <p>Petit rappel : votre rendez-vous approche.</p>
      <p><strong>Prestation :</strong> ${escapeHtml(appointment.service_name)}<br>
      <strong>Date :</strong> ${escapeHtml(when)} (heure de Tunisie)<br>
      <strong>Prix :</strong> ${Number(appointment.price_tnd).toFixed(3)} TND</p>
      <p>Pour demander une modification, connectez-vous à votre espace client :</p>
      <p><a href="https://barberianera.github.io/account.html">Mon compte Barberia Nera</a></p>
    </div>`;

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Authorization": `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: fromEmail,
        to: [email],
        subject: "Rappel de votre rendez-vous — Barberia Nera",
        html
      })
    });

    if (!response.ok) {
      const detail = await response.text();
      results.push({ appointmentId: appointment.id, sent: false, reason: detail.slice(0, 300) });
      continue;
    }

    const { error: updateError } = await admin
      .from("appointments")
      .update({ reminder_sent_at: new Date().toISOString() })
      .eq("id", appointment.id)
      .is("reminder_sent_at", null);

    results.push({ appointmentId: appointment.id, sent: !updateError, ...(updateError ? { reason: updateError.message } : {}) });
  }

  return new Response(JSON.stringify({ checked: appointments?.length || 0, results }), {
    status: 200, headers: corsHeaders
  });
});

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char] || char);
}
