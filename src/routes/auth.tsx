import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { authFetch } from "@/lib/api";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";

type Mode = "signin" | "signup" | "magic" | "forgot";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { mode?: Mode } => {
    const m = s["mode"];
    return m === "signup" || m === "magic" || m === "forgot" || m === "signin" ? { mode: m } : {};
  },
  head: () => ({
    meta: [
      { title: "Sign in to Snitch" },
      { name: "description", content: "Sign in or create your free Snitch account." },
      { property: "og:title", content: "Sign in to Snitch" },
      { property: "og:description", content: "Sign in or create your free Snitch account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

/** Returns true when the given ISO date is at least 18 years ago. */
function isAdult(iso: string): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const cutoff = new Date();
  cutoff.setFullYear(cutoff.getFullYear() - 18);
  return d <= cutoff;
}

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>(search.mode ?? "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [agree, setAgree] = useState(false);
  const [website, setWebsite] = useState(""); // honeypot: bots fill it, humans never see it
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setMode(search.mode ?? "signin");
    setFormError(null);
  }, [search.mode]);

  // Signed-in users go straight to the dashboard.
    useEffect(() => {
    let cancelled = false;

    async function routeUser() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || cancelled) return;
      const payload = await authFetch("/api/me/profile");
      const profile = payload.profile as {
        is_adult?: boolean;
        industry?: string | null;
        product?: string | null;
        region?: string | null;
        scale?: string | null;
        onboarded?: boolean
      } | null;
      
      if (profile?.is_adult !== true && user.user_metadata?.["is_adult"] !== true) {
        await navigate({ to: "/complete-signup", replace: true });
        return;
      }
      const done = Boolean(
        profile?.onboarded ||
        (profile?.industry && profile?.product && profile?.region && profile?.scale)
      );
        await navigate({ to: done ? "/dashboard" : "/onboarding", replace: true });
    };

    void routeUser();

    const { data } = supabase.auth.onAuthStateChange((e) => {
      if (e === "SIGNED_IN") void routeUser();
    });

    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, [navigate]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (website) return; // bot
    setFormError(null);
    setBusy(true);
    try {
            if (mode === "signup") {
        if (!isAdult(birthDate)) throw new Error("You must be 18 or older to use Snitch.");
        if (!agree) throw new Error("Please accept the terms and privacy policy.");
        const res = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email,
            password,
            display_name: name.trim().slice(0, 80),
            birth_date: birthDate,
            agree: true,
          }),
        });
        const body = (await res.json().catch(() => null)) as {
          error?: string;
          needsEmailConfirm?: boolean;
          session?: { access_token: string; refresh_token: string } | null;
        } | null;
        if (!res.ok) throw new Error(body?.error ?? "Signup failed.");
        if (body?.session) {
          const { error } = await supabase.auth.setSession({
            access_token: body.session.access_token,
            refresh_token: body.session.refresh_token,
          });
          if (error) throw error;
        } else {
          setSent("Check your email to confirm your account.");
        }
      } else if (mode === "signin") {
        const res = await fetch("/api/auth/signin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const body = (await res.json().catch(() => null)) as {
          error?: string;
          session?: { access_token: string; refresh_token: string };
        } | null;
        if (!res.ok || !body?.session) {
          throw new Error(body?.error ?? "Incorrect email or password. Please try again.");
        }
        const { error } = await supabase.auth.setSession({
          access_token: body.session.access_token,
          refresh_token: body.session.refresh_token,
        });
        if (error) throw error;
      } else if (mode === "magic") {
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: window.location.origin, shouldCreateUser: false },
        });
        if (error) throw error;
        setSent("Check your email for a sign-in link.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setSent("If an account exists, a reset link is on its way.");
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : "Something went wrong.";
      const msg = raw.includes("18 or older")
        ? "You must be 18 or older to use Snitch."
        : /invalid login credentials/i.test(raw)
          ? "Incorrect email or password. Please try again."
          : raw;
      setFormError(msg);
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  async function onGoogle() {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) toast.error("Google sign-in failed. Please try again.");
  }

  const titles: Record<Mode, string> = {
    signin: "Sign in",
    signup: "Create your account",
    magic: "Email me a sign-in link",
    forgot: "Reset your password",
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-5 py-12">
      <Link to="/" className="mb-10 text-2xl">
        Snitch
      </Link>
      <div className="w-full max-w-sm rounded-2xl bg-card p-8">
        <h1 className="text-3xl">{titles[mode]}</h1>

        {sent ? (
          <p className="mt-6 text-muted-foreground">{sent}</p>
        ) : (
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            {mode === "signup" && (
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            {(mode === "signin" || mode === "signup") && (
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  minLength={8}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            )}
            {mode === "signup" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="dob">Date of birth</Label>
                  <Input
                    id="dob"
                    type="date"
                    required
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">
                    You must be 18 or older. We only keep a yes or no, not your birth date.
                  </p>
                </div>
                                <label className="flex items-start gap-3 text-sm text-muted-foreground">
                  <Checkbox
                    checked={agree}
                    onCheckedChange={(v) => setAgree(v === true)}
                    required
                  />
                  <span>
                    I agree to the{" "}
                    <Link
                      to="/terms"
                      className="text-foreground underline underline-offset-4 hover:text-foreground/80"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Terms and Conditions
                    </Link>
                    and{" "}
                    <Link
                      to="/privacy"
                      className="text-foreground underline underline-offset-4 hover:text-foreground/80"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Privacy Policy
                    </Link>
                    . You must accept to create an account.
                  </span>
                </label>
              </>
            )}
            {/* Honeypot for bot protection, hidden from people and screen readers */}
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="hidden"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
            {formError && (
              <p role="alert" className="text-sm text-destructive">
                {formError}
              </p>
            )}
            <Button type="submit" size="pill" className="w-full" disabled={busy}>
              {busy ? "Please wait" : mode === "signup" ? "Create account" : mode === "signin" ? "Sign in" : "Send link"}
            </Button>
          </form>
        )}

        {!sent && (mode === "signin" || mode === "signup") && (
          <>
            <div className="my-6 text-center text-xs text-muted-foreground">or</div>
            <Button variant="secondary" size="pill" className="w-full" onClick={onGoogle}>
              Continue with Google
            </Button>
          </>
        )}

        <div className="mt-6 space-y-2 text-sm">
          {mode !== "signin" && (
            <button className="block text-link" onClick={() => { setSent(null); setMode("signin"); }}>
              Have an account? Sign in
            </button>
          )}
          {mode !== "signup" && (
            <button className="block text-link" onClick={() => { setSent(null); setMode("signup"); }}>
              New here? Create a free account
            </button>
          )}
          {mode === "signin" && (
            <>
              <button className="block text-link" onClick={() => setMode("magic")}>
                Email me a sign-in link instead
              </button>
                            <button
                type="button"
                className="block text-link"
                onClick={() => void navigate({ to: "/forget-password" })}
              >
                Forgot password?
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
