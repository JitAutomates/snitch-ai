import {
  AGE_GATE_MESSAGE,
  meetsMinimumAge,
} from "@/lib/age-verification";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";

const Body = z
  .object({
    email: z.string().email().max(320),
    password: z.string().min(8).max(128),
    display_name: z.string().trim().max(80).optional().default(""),
    birth_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    agree: z.literal(true),
  })
  .strict();

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function post({ request }: { request: Request }) {
  try {
    const parsed = Body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invalid signup payload" }, 400);

    // Age gate — never persist birth_date
    if (!meetsMinimumAge(parsed.data.birth_date)) {
      return json({ error: AGE_GATE_MESSAGE }, 400);
    }

    try {
      const { isPasswordLeaked, LEAKED_PASSWORD_MESSAGE } = await import(
        "@/server/password-policy"
      );
      if (await isPasswordLeaked(parsed.data.password)) {
        return json({ error: LEAKED_PASSWORD_MESSAGE }, 400);
      }
    } catch (e) {
      console.error("[auth/signup] password leak check failed", e);
      return json(
        { error: "Could not verify password safety. Try again in a moment." },
        503,
      );
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as import("@supabase/supabase-js").SupabaseClient;
    const {
      clientIp,
      hashIp,
      countRecent,
      recordEvent,
      SIGNUP_LIMIT,
    } = await import("@/server/auth-rate-limit");

    const ipHash = hashIp(clientIp(request));
    const recent = await countRecent(db, ipHash, "signup");
    if (recent >= SIGNUP_LIMIT) {
      return json(
        { error: "Too many signups from this network. Try again in a minute." },
        429,
      );
    }
    await recordEvent(db, ipHash, "signup");

    const url = process.env["SUPABASE_URL"];
    const anon =
      process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"];
    if (!url || !anon) return json({ error: "Auth is not configured" }, 500);

    const { trustedAppOrigin } = await import("@/server/app-origin.server");
    const origin = trustedAppOrigin();

    const client = createClient(url, anon, {
      auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
    });

    const displayName = parsed.data.display_name.trim().slice(0, 80);

    const { data, error } = await client.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        emailRedirectTo: origin,
        data: {
          display_name: displayName || undefined,
          // Flags only — do not store birth_date
          is_adult: true,
          age_verified: true,
        },
      },
    });

    if (error) return json({ error: error.message }, 400);

    if (data.user) {
      const { error: profileError } = await db.from("profiles").upsert(
        {
          id: data.user.id,
          is_adult: true,
          age_verified: true,
          display_name: displayName || null,
        },
        { onConflict: "id" },
      );
      if (profileError) {
        console.error("[auth/signup] profile upsert", profileError);
      } else {
        try {
          const { grantCardFreeTrial } = await import("@/server/trial");
          await grantCardFreeTrial(db, data.user.id);
        } catch (e) {
          console.error("[auth/signup] trial grant", e);
        }
      }
    }
    
    return json({
      ok: true,
      needsEmailConfirm: !data.session,
      session: data.session
        ? {
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
          }
        : null,
    });
  } catch (e) {
    console.error("[auth/signup]", e);
    return json({ error: "Signup failed" }, 502);
  }
}

export const Route = createFileRoute("/api/auth/signup")({
  server: { handlers: { POST: post } },
});
