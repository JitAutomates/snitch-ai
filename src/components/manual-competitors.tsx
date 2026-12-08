import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { authFetch } from "@/lib/api";
import { MANUAL_COMPETITOR_LIMIT, ManualCompetitorInput } from "@/lib/manual-competitors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const SavedCompetitors = z.object({ competitors: z.array(z.object({
  id: z.string().uuid(), name: z.string(), company_url: z.string().url(),
})) });
const queryKey = ["manual-competitors"] as const;

export function ManualCompetitors({ premium, onChanged }: { premium: boolean; onChanged: () => void }) {
  const client = useQueryClient();
  const [name, setName] = useState("");
  const [website, setWebsite] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const list = useQuery({ queryKey, queryFn: async () => SavedCompetitors.parse(await authFetch("/api/competitors/manual")).competitors });
  const rows = list.data ?? [];
  const change = useMutation({
    mutationFn: ({ method, body }: { method: "POST" | "DELETE"; body: unknown }) =>
      authFetch("/api/competitors/manual", { method, body: JSON.stringify(body) }),
    onSuccess: async (_data, variables) => {
      if (variables.method === "POST") { setName(""); setWebsite(""); }
      setMessage(variables.method === "POST" ? "Competitor added. Research will appear after the next scheduled refresh." : "Competitor removed.");
      await client.invalidateQueries({ queryKey });
      onChanged();
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : "Could not save extra competitors."),
  });
  const refresh = useMutation({
    // Reuse the existing authenticated, ten-minute-cooldown activity workflow for this saved peer, never peer discovery.
    mutationFn: (competitorId: string) => authFetch("/api/activity/refresh", { method: "POST", body: JSON.stringify({ reason: "manual", competitorId }) }),
    onSuccess: (result) => {
      setMessage(result.failures?.length ? "Refresh finished, but some competitor research was unavailable. Try again later." : "Activity refresh finished for this competitor. Pricing follows the next monthly refresh.");
      onChanged();
    },
    onError: (cause) => setError(cause instanceof Error ? cause.message : "Could not refresh activity."),
  });
  const busy = change.isPending || refresh.isPending;
  const clearFeedback = () => { setError(null); setMessage(null); };

  return <section aria-labelledby="extra-competitors-heading" className="space-y-4">
    <div className="flex items-baseline justify-between gap-3">
      <h2 id="extra-competitors-heading" className="text-lg tracking-tight">Your extra competitors</h2>
      <span className="text-xs text-muted-foreground">{rows.length}/{MANUAL_COMPETITOR_LIMIT}</span>
    </div>
    {list.isPending ? <p className="text-sm text-muted-foreground">Loading extra competitors…</p> : list.isError ?
      <div role="alert" className="text-sm text-destructive">Could not load extra competitors. <Button variant="ghost" size="sm" onClick={() => void list.refetch()}>Try again</Button></div> :
      rows.length === 0 ? <p className="text-sm text-muted-foreground">Add up to 3 companies you care about that auto-detect missed.</p> :
      <ul className="space-y-3">{rows.map((row) => <li key={row.id} className="rounded-2xl border border-border/60 bg-card p-5">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            {premium ? <Link to="/competitor-monitor" search={{ id: row.id }} className="underline underline-offset-4">{row.name}</Link> : <p>{row.name}</p>}
            <a href={row.company_url} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all text-sm text-muted-foreground underline underline-offset-4">{row.company_url}</a>
          </div>
          <Button variant="ghost" size="sm" disabled={busy} aria-label={`Remove ${row.name}`} onClick={() => {
            clearFeedback(); change.mutate({ method: "DELETE", body: { id: row.id } });
          }}>Remove</Button>
        </div>
        {premium && <Button variant="secondary" size="sm" className="mt-3" disabled={busy} aria-label={`Refresh ${row.name}`} onClick={() => { clearFeedback(); refresh.mutate(row.id); }}>Refresh this competitor</Button>}
      </li>)}</ul>}
    <form className="rounded-2xl border border-border/60 bg-card p-5" onSubmit={(event) => {
      event.preventDefault(); clearFeedback();
      const parsed = ManualCompetitorInput.safeParse({ name, company_url: website });
      if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Enter a company name and public HTTPS website."); return; }
      change.mutate({ method: "POST", body: parsed.data });
    }}>
      <fieldset disabled={busy || list.isPending || list.isError || rows.length >= MANUAL_COMPETITOR_LIMIT} className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2"><Label htmlFor="extra-company-name">Company name</Label><Input id="extra-company-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required /></div>
        <div className="space-y-2"><Label htmlFor="extra-company-website">Company website</Label><Input id="extra-company-website" type="url" placeholder="https://company.com" value={website} onChange={(event) => setWebsite(event.target.value)} maxLength={2048} required /></div>
        <Button type="submit" className="justify-self-start rounded-full">{change.isPending ? "Saving…" : "Add"}</Button>
      </fieldset>
      {rows.length >= MANUAL_COMPETITOR_LIMIT && <p className="mt-3 text-sm text-muted-foreground">You can add up to 3 extra competitors. Remove one before adding another.</p>}
    </form>
    <p className="text-xs text-muted-foreground">Available on Free and Premium. Extra companies join scheduled pricing and activity research. Premium refresh checks this company’s activity, with a ten-minute cooldown. It does not discover new peers.</p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
  </section>;
}
