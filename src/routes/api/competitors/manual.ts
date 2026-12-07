import { createFileRoute } from "@tanstack/react-router";
import { ManualCompetitorId, ManualCompetitorInput, MANUAL_COMPETITOR_LIMIT } from "@/lib/manual-competitors";

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function handle(request: Request, method: "GET" | "POST" | "DELETE") {
  try {
    const { requireUser } = await import("@/server/require-user");
    const auth = await requireUser(request);
    if (auth instanceof Response) return auth;
    const uid = auth.user.id;

    if (method === "GET") {
      const { data, error } = await auth.db.from("competitors")
        .select("id, name, company_url, source, rank, resolved_at")
        .eq("user_id", uid).eq("source", "manual")
        .order("rank", { ascending: true }).limit(MANUAL_COMPETITOR_LIMIT);
      if (error) return json({ error: "Could not load extra competitors." }, 502);
      return json({ competitors: data ?? [] });
    }

    const body: unknown = await request.json().catch(() => null);
    if (method === "POST") {
      const parsed = ManualCompetitorInput.safeParse(body);
      if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Enter a company name and public HTTPS website." }, 400);
      // The service-only SQL function locks per owner and allocates an unused 101–103 slot atomically.
      const { data, error } = await auth.db.rpc("add_manual_competitor", {
        p_user_id: uid, p_name: parsed.data.name, p_company_url: parsed.data.company_url,
      });
      if (error) {
        if (error.message.includes("manual_competitor_limit")) return json({ error: "You can add up to 3 extra competitors. Remove one before adding another." }, 400);
        if (error.code === "23505") return json({ error: "That website is already in your competitor list." }, 400);
        if (error.code === "PGRST202" || error.code === "42883") return json({ error: "Extra competitors are not configured yet. The owner needs to apply the manual-competitor SQL." }, 503);
        return json({ error: "Could not add this competitor." }, 502);
      }
      return json({ competitor: data }, 201);
    }

    const parsed = ManualCompetitorId.safeParse(body);
    if (!parsed.success) return json({ error: "Choose a valid extra competitor." }, 400);
    const { data, error } = await auth.db.from("competitors").delete()
      .eq("user_id", uid).eq("source", "manual").eq("id", parsed.data.id).select("id");
    if (error) return json({ error: "Could not remove this competitor." }, 502);
    if (!data?.length) return json({ error: "Extra competitor not found." }, 404);
    return json({ ok: true });
  } catch {
    return json({ error: "Could not manage extra competitors. Try again." }, 502);
  }
}

export const Route = createFileRoute("/api/competitors/manual")({
  server: { handlers: {
    GET: ({ request }) => handle(request, "GET"),
    POST: ({ request }) => handle(request, "POST"),
    DELETE: ({ request }) => handle(request, "DELETE"),
  } },
});