// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadWorkflowCompetitors } from "@/lib/competitors.server";

describe("workflow competitor selection", () => {
  it("includes three manual peers even when ten automatic peers exist and excludes other owners", async () => {
    const rows = [
      ...Array.from({ length: 12 }, (_, rank) => ({ id: `auto-${rank}`, user_id: "owner", source: "exa", rank })),
      ...Array.from({ length: 3 }, (_, rank) => ({ id: `manual-${rank}`, user_id: "owner", source: "manual", rank: 101 + rank })),
      { id: "other-user", user_id: "other", source: "manual", rank: 101 },
    ];
    const db = { from: () => {
      let selected = [...rows];
      const chain = {
        select: () => chain,
        eq: (column: "user_id" | "source", value: string) => { selected = selected.filter(row => row[column] === value); return chain; },
        neq: (column: "source", value: string) => { selected = selected.filter(row => row[column] !== value); return chain; },
        order: () => { selected.sort((a, b) => a.rank - b.rank); return chain; },
        limit: async (count: number) => ({ data: selected.slice(0, count), error: null }),
      }; return chain;
    } } as unknown as SupabaseClient;
    const result = await loadWorkflowCompetitors(db, "owner");
    expect(result.data).toHaveLength(13);
    expect(result.data.map(row => row.id)).toEqual([...Array.from({ length: 10 }, (_, i) => `auto-${i}`), "manual-0", "manual-1", "manual-2"]);
  });
});
