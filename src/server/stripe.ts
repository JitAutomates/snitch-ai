import Stripe from "stripe";
import { trustedAppOrigin } from "./app-origin.server";

export function getStripe(): Stripe {
  const key = process.env["STRIPE_SECRET_KEY"];
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  return new Stripe(key, {
    // Keep the configured API version; the installed SDK types target an older release.
    apiVersion: "2025-03-31.basil" as Stripe.LatestApiVersion,
    typescript: true,
  });
}

export function appOrigin(_request?: Request): string {
  return trustedAppOrigin();
}

export async function bearerUserId(request: Request): Promise<string | null> {
  const token = /^Bearer ([^\s,]+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return null;
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"];
  if (!url || !key) return null;
  const { createClient } = await import("@supabase/supabase-js");
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user.id;
}
