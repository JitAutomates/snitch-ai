import { createFileRoute } from "@tanstack/react-router";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function post({ request }: { request: Request }) {
  try {
    const { authenticateCronRequest } = await import(
      "@/integrations/supabase/cron-auth"
    );
    const denied = await authenticateCronRequest(request);
    if (denied) return denied;

    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const db = supabaseAdmin as import("@supabase/supabase-js").SupabaseClient;
    const { sendTrialReminders, expireDueTrials } = await import(
      "@/server/trial"
    );

    const reminders = await sendTrialReminders(db);
    const expired = await expireDueTrials(db);

    return json({
      ok: true,
      remindersSent: reminders.sent,
      reminderErrors: reminders.errors,
      expired: expired.expired,
    });
  } catch (e) {
    console.error("[cron/trial-lifecycle]", e);
    return json(
      { error: e instanceof Error ? e.message : "Trial lifecycle failed" },
      502,
    );
  }
}

export const Route = createFileRoute("/api/cron/trial-lifecycle")({
  server: { handlers: { POST: post } },
});
