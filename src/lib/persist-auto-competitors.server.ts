import type { SupabaseClient } from "@supabase/supabase-js";

type AutoPeer = { name: string; company_url: string | null; scale: string | null; sales_estimate: string | null; exa_id: string | null; rank: number };

/** Replace discovery results without overwriting user-added competitors or their IDs. */
export async function replaceAutomaticCompetitors(db: SupabaseClient, userId: string, peers: AutoPeer[]) {
  const { error: deleteError } = await db.from("competitors").delete().eq("user_id", userId).eq("source", "exa");
  if (deleteError) throw new Error("Could not replace competitors");
  if (!peers.length) return;
  const { error: insertError } = await db.from("competitors").upsert(
    peers.map((peer) => ({ ...peer, user_id: userId, source: "exa", resolved_at: new Date().toISOString() })),
    { onConflict: "user_id,company_url", ignoreDuplicates: true },
  );
  if (insertError) throw new Error("Could not save competitors");
}
