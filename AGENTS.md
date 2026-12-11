<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Landing animation media is served through a Lovable Assets JSON pointer, not a committed video binary, to keep deployment assets lightweight.
- Age checks use the shared browser-safe UTC calendar validator in both sign-up flows and their server handlers; retain legacy age flag column names for compatibility, not as claims of legal adulthood.
- Settings business-field comparisons and appearance persistence live in a browser-safe utility; the root applies saved preferences after hydration so navigation retains them without a theme-provider refactor.
- Only `resolvePeersWithExa` in `src/server/peers/resolve-peers.ts` may contact Exa; only POST `/api/peers/resolve` may import it, dynamically inside its server handler, to keep secrets out of client bundles.
- Peer resolution accepts only onboarding/profile_change with a verified user JWT or monthly with a verified cron bearer; user IDs always come from verified auth or cron-authorized due profiles, never request bodies.
- Keep the Exa call-path guard in CI and security regression tests to prevent new client or alternate resolver paths.
- Pricing provider calls live only in `src/server/pricing/extract-peer-prices.ts`, dynamically imported by the authenticated pricing POST handler; browser-safe parsing and series helpers live in `src/lib/peer-pricing.ts` so UI never imports provider code.
- Peer-pricing SQL is provided for manual execution in `docs/peer-prices.sql`; history is append-only and charts separate currencies to avoid treating incomparable prices as one series.
- Daily brief generation lives in a server-only module dynamically imported by its verified API handler; browser-safe schemas and pricing comparisons live in a separate utility to prevent provider code reaching the UI.
- Brief regeneration inserts with conflict-ignore then updates only generated fields, never pinned; column-scoped SQL grants keep user edits limited to pinning and preserve concurrent pin changes.
- Plan-gated presentation uses the shared PlanBlur wrapper and browser-safe planDisplayAccess helper; inert content and a Billing link prevent interacting with blurred controls without changing data authorization.
- Brief generation reserves and finalizes durable database limits around provider work; profile edits use canonical public profiles guarded by a database trigger so direct requests cannot bypass cooldowns.
- Manual brief requests check the effective server plan, and the SQL reservation checks subscription or unexpired-trial eligibility for regeneration, including onboarding retries; this prevents expired Premium labels from authorizing paid work.
- Manual competitors use the authenticated manual API and a service-role-only, owner-locking SQL slot allocator; this enforces concurrent caps without browser writes.
- Workflow competitor reads use separate automatic/manual bounds in competitors.server.ts, and automatic replacement deletes only Exa rows with conflict-ignore inserts; this preserves manual IDs and includes extra peers in research.
- Automatic peer persistence is isolated in persist-auto-competitors.server.ts so preservation of manual records can be regression-tested without another provider call path.
- Keep billing protection in the native profiles_protect trigger; never call a trigger function as an ordinary function, which breaks trusted Stripe customer and subscription writes.
- Signup and Stripe return destinations use trustedAppOrigin, never request hosts, to prevent caller-controlled redirects.
- Wrong password-reset codes must not mutate an owner's challenge or impose account-wide lockouts; only mailbox proof permits verification writes.
- Keep HK region aliases, domains and query builders in news-query.ts; generate-niche-news.ts alone performs local-first search with one fallback below three usable unique hits, preserving other regions and trigger fan-out.
