import { createFileRoute } from "@tanstack/react-router";
import { createHash, timingSafeEqual } from "node:crypto";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

function isAllowedCronToken(token: string): boolean {
  const secrets = [
    process.env["NEWS_CRON_SECRET"],
    process.env["PEER_MONTHLY_CRON_SECRET"],
  ].filter((s): s is string => Boolean(s && s.length > 0));

  if (secrets.length === 0) return false;

  const digest = (value: string) =>
    createHash("sha256").update(value, "utf8").digest();
  const tokenDigest = digest(token);
  return secrets.some((secret) =>
    timingSafeEqual(tokenDigest, digest(secret)),
  );
}

async function post({ request }: { request: Request }) {
  try {
    const match = /^Bearer ([^\s,]+)$/i.exec(
      request.headers.get("authorization") ?? "",
    );
    const token = match?.[1];
    if (!token) return json({ error: "Unauthorized" }, 401);

    if (!isAllowedCronToken(token)) {
      try {
        const { authenticateCronRequest } = await import(
          "@/integrations/supabase/cron-auth"
        );
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
      } catch {
        return json({ error: "Unauthorized" }, 401);
      }
    }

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
