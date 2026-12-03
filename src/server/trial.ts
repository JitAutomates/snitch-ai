import type { SupabaseClient } from "@supabase/supabase-js";

export const TRIAL_DAYS = 5;

export function trialEndsAt(from = new Date()): Date {
  const d = new Date(from.getTime());
  d.setUTCDate(d.getUTCDate() + TRIAL_DAYS);
  return d;
}

export type PlanRow = {
  plan: string | null;
  plan_renews_at: string | null;
  stripe_subscription_id: string | null;
  trial_started_at?: string | null;
};

/** True premium: active Stripe sub, or unexpired card-free trial window. */
export function effectivePlanFromRow(row: PlanRow | null | undefined): {
  plan: "free" | "premium";
  isTrial: boolean;
  renewsAt: string | null;
} {
  if (!row || row.plan !== "premium") {
    return { plan: "free", isTrial: false, renewsAt: null };
  }
  const hasSub = Boolean(row.stripe_subscription_id);
  const renewsAt = row.plan_renews_at;
  const stillActive =
    hasSub ||
    (Boolean(renewsAt) && new Date(renewsAt as string).getTime() > Date.now());

  if (!stillActive) {
    return { plan: "free", isTrial: false, renewsAt: null };
  }
  return {
    plan: "premium",
    isTrial: !hasSub,
    renewsAt: renewsAt ?? null,
  };
}

/**
 * One-time 5-day premium trial (service_role only).
 * No-ops if trial already started or a Stripe sub exists.
 */
export async function grantCardFreeTrial(
  db: SupabaseClient,
  userId: string,
): Promise<{ granted: boolean; endsAt: string | null }> {
  const { data: row } = await db
    .from("profiles")
    .select("plan, plan_renews_at, stripe_subscription_id, trial_started_at")
    .eq("id", userId)
    .maybeSingle();

  if (row?.stripe_subscription_id) {
    return { granted: false, endsAt: row.plan_renews_at ?? null };
  }
  if (row?.trial_started_at) {
    return { granted: false, endsAt: row.plan_renews_at ?? null };
  }

  const ends = trialEndsAt().toISOString();
  const now = new Date().toISOString();
  const { error } = await db
    .from("profiles")
    .update({
      plan: "premium",
      plan_renews_at: ends,
      plan_updated_at: now,
      trial_started_at: now,
      trial_reminder_sent_at: null,
    })
    .eq("id", userId);

  if (error) throw new Error(error.message);
  return { granted: true, endsAt: ends };
}

/** Demote expired trial accounts that still say premium. */
export async function expireDueTrials(
  db: SupabaseClient,
): Promise<{ expired: number }> {
  const now = new Date().toISOString();
  const { data, error } = await db
    .from("profiles")
    .update({
      plan: "free",
      plan_updated_at: now,
    })
    .eq("plan", "premium")
    .is("stripe_subscription_id", null)
    .not("trial_started_at", "is", null)
    .lt("plan_renews_at", now)
    .select("id");

  if (error) throw new Error(error.message);
  return { expired: data?.length ?? 0 };
}

export async function sendTrialEndingEmail(
  to: string,
  endsAtIso: string,
): Promise<void> {
  const key = process.env["RESEND_API_KEY"];
  if (!key) throw new Error("RESEND_API_KEY is not configured");
  const from = process.env["RESEND_FROM"] ?? "Snitch <onboarding@resend.dev>";
  const when = new Date(endsAtIso).toLocaleString("en-HK", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Hong_Kong",
  });
  const app =
    process.env["SNITCH_APP_URL"]?.replace(/\/$/, "") ?? "https://snitchai.org";

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: "Your Snitch Premium trial ends tomorrow",
      text:
        `Your free 5-day Premium trial on Snitch ends around ${when} (Hong Kong time).\n\n` +
        `Upgrade anytime to keep full monitors, news, pricing, and daily briefs:\n` +
        `${app}/billing\n\n` +
        `If you do nothing, your account returns to the Free plan automatically.\n`,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Trial email failed (${res.status}): ${body.slice(0, 120)}`);
  }
}

/** Users in trial whose end is between ~24h and ~48h from now, not yet reminded. */
export async function sendTrialReminders(
  db: SupabaseClient,
): Promise<{ sent: number; errors: string[] }> {
  const now = Date.now();
  const in24 = new Date(now + 24 * 3600 * 1000).toISOString();
  const in48 = new Date(now + 48 * 3600 * 1000).toISOString();

  const { data: rows, error } = await db
    .from("profiles")
    .select("id, plan_renews_at")
    .eq("plan", "premium")
    .is("stripe_subscription_id", null)
    .not("trial_started_at", "is", null)
    .is("trial_reminder_sent_at", null)
    .gte("plan_renews_at", in24)
    .lt("plan_renews_at", in48);

  if (error) throw new Error(error.message);

  let sent = 0;
  const errors: string[] = [];

  for (const row of rows ?? []) {
    const endsAt = row.plan_renews_at as string;
    try {
      const { data: userData, error: userErr } =
        await db.auth.admin.getUserById(row.id as string);
      if (userErr || !userData.user?.email) {
        errors.push(`${row.id}: no email`);
        continue;
      }
      await sendTrialEndingEmail(userData.user.email, endsAt);
      await db
        .from("profiles")
        .update({ trial_reminder_sent_at: new Date().toISOString() })
        .eq("id", row.id);
      sent += 1;
    } catch (e) {
      errors.push(
        `${row.id}: ${e instanceof Error ? e.message.slice(0, 80) : "fail"}`,
      );
    }
  }
  return { sent, errors };
}
