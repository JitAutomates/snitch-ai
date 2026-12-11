# Current request: two-phase Hong Kong niche news
- [x] Centralize region aliases and local domains; add conditional local-first Tavily search without changing triggers or UI.
- [x] Verify local coverage, fallback/errors, source ordering and unchanged non-HK requests: all 196 tests pass and build is clean. Live Tavily/LLM generation was not exercised.

# Previous request: selected security findings
- [x] Fix and test trusted signup/billing return destinations and password-reset lockout prevention; 171 tests and preview checks pass.
- [x] Mark three selected code findings fixed; dismiss intentional public reset-email behavior after verifying mailbox-only proof delivery.
- [ ] Enable Supabase leaked-password protection. Waiting on the owner's external Supabase dashboard setting.

# Previous request: manual extra competitors
- [x] Add server-only, atomic three-slot saving and apply the SQL to the connected project.
- [x] Add Monitors list, add/remove form and existing activity refresh action; preserve Premium detail gates.
- [x] Test validation, ownership, limits, auto-peer preservation and workflow inclusion.
- [x] Verify preview/build and commit the finished feature.

# Earlier task tracking (not part of this request)
# Current task
- [x] Fix the latest Billing syntax and plan-loading errors and unreachable age-confirmation code; automatic build passes, 15 checks pass, and landing/sign-in open without errors.
- [ ] Update age verification and related notices to 13+, including server checks and regression tests.
- [ ] Enforce durable server-side brief and profile timeouts, update Premium features, and verify rules.
- [x] Add Free-plan blur for news, pricing and brief history; regeneration and Billing destinations verified with plan interaction tests. Hosted signed-in checks unavailable for external Supabase.
- [x] Fix current build blockers; automatic build passes, all 25 brief/routing checks pass, and public pages open without errors.
- [x] Resolve the existing pricing regression mismatch: provider denials stop daily processing and the regression test passes.
- [ ] Implement saved daily briefs, owner-only pinning SQL, DB-only generation API, history UI and regression tests.
- [ ] Verify daily briefs; external Supabase signed-in checks and SQL execution require user action.
- [ ] Add peer-pricing SQL for user execution, website-only extractor, authenticated refresh, onboarding trigger and real chart.
- [ ] Verify pricing boundaries, plan selection, route registration and read-only chart; report SQL/credential blockers.
- [ ] Enforce exclusive Exa resolver path, JWT/cron authentication, and server-only secrets.
- [ ] Add call-path guard and security regression tests; verify existing client triggers and competitors read.
- [x] Add Settings profile, subscription, appearance, and account controls.
- [x] Test peer refresh conditions, appearance rules, DELETE confirmation, and signed-out protection.
- [ ] Verify signed-in profile persistence and Settings interactions. Blocked: Lovable Cloud account-session minting reports database unavailable.
- [x] Create and review the seamless 10-second price widget video.
- [x] Replace only landing media, preserving size and position.
- [x] Verify playback and unchanged page layout.
- [x] Build /monitors page: dashboard shell, sample monitors, add dialog, free-plan 1-active limit (local state only).
