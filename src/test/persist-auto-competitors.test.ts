// @vitest-environment node
import { expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { replaceAutomaticCompetitors } from "@/lib/persist-auto-competitors.server";

it("preserves manual IDs and ignores rediscovery of a saved manual website", async () => {
  let rows = [
    { id: "saved-manual", user_id: "owner", source: "manual", company_url: "https://manual.com" },
    { id: "old-auto", user_id: "owner", source: "exa", company_url: "https://old.com" },
    { id: "other-auto", user_id: "other", source: "exa", company_url: "https://other.com" },
  ];
  const db = { from: () => ({
    delete: () => {
      const filters: [string, string][] = [];
      const chain = { eq: (column: string, value: string) => { filters.push([column, value]); return chain; },
        then: (resolve: (result: { error: null }) => void) => {
          rows = rows.filter(row => !filters.every(([column, value]) => row[column as keyof typeof row] === value)); resolve({ error: null });
        } }; return chain;
    },
    upsert: async (incoming: typeof rows, options: { ignoreDuplicates: boolean; onConflict: string }) => {
      expect(options).toEqual({ onConflict: "user_id,company_url", ignoreDuplicates: true });
      for (const row of incoming) if (!rows.some(saved => saved.user_id === row.user_id && saved.company_url === row.company_url)) rows.push(row);
      return { error: null };
    },
  }) } as unknown as SupabaseClient;
  const peer = { name: "Acme", company_url: "https://manual.com", scale: null, sales_estimate: null, exa_id: null, rank: 1 };
  await replaceAutomaticCompetitors(db, "owner", [peer, { ...peer, company_url: "https://new.com", rank: 2 }]);
  expect(rows.find(row => row.company_url === "https://manual.com")).toEqual({ id: "saved-manual", user_id: "owner", source: "manual", company_url: "https://manual.com" });
  expect(rows.some(row => row.id === "old-auto")).toBe(false);
  expect(rows.some(row => row.id === "other-auto")).toBe(true);
  expect(rows.some(row => row.company_url === "https://new.com")).toBe(true);
});
