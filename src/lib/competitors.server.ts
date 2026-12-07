import type { SupabaseClient } from "@supabase/supabase-js";
import { AUTO_COMPETITOR_LIMIT, MANUAL_COMPETITOR_LIMIT } from "./manual-competitors";

/** Separate bounded reads keep manual rows from being crowded out by ranked auto peers. */
export async function loadWorkflowCompetitors(db: SupabaseClient, userId: string) {
  const columns = "id, name, company_url";
  const [auto, manual] = await Promise.all([
    db.from("competitors").select(columns).eq("user_id", userId)
      .neq("source", "manual").order("rank", { ascending: true }).limit(AUTO_COMPETITOR_LIMIT),
    db.from("competitors").select(columns).eq("user_id", userId)
      .eq("source", "manual").order("rank", { ascending: true }).limit(MANUAL_COMPETITOR_LIMIT),
  ]);
  return { data: [...(auto.data ?? []), ...(manual.data ?? [])], error: auto.error ?? manual.error };
}