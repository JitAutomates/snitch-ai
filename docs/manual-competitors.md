# Extra competitors

Free and Premium accounts can save up to three additional companies on Monitors. Company names are trimmed and limited to 120 characters. Websites must pass the pricing public-company validator, use HTTPS, and not be social networks or directories.

The authenticated GET/POST/DELETE `/api/competitors/manual` handler derives ownership from the verified JWT and uses the existing server-only admin client. No browser writes or Exa discovery occur. Premium detail access remains gated separately.

`supabase/migrations/20261208003055_dca9fab3-db12-4a21-b6f5-fb8528142def.sql` create the service-role-only `add_manual_competitor` function. It locks the owner's profile while assigning a free rank from 101–103. A partial unique index and check constraint bound slots even with simultaneous requests. Website uniqueness also covers automatic peers. This migration has been applied to the connected project.

Automatic resolution deletes only `source = 'exa'` rows and ignores conflicting saved URLs on insert. Manual IDs survive refresh. Pricing, activity and summaries load up to ten automatic and three manual rows in separate bounded queries. Monitor/detail reads include manual rows. Niche news is industry/profile-based and does not iterate peers.

Adding a company does not launch paid research. It joins the next existing scheduled pricing/activity/summary run. Premium's “Refresh this competitor” reuses `/api/activity/refresh` with `reason: manual` and the saved competitor ID: the server checks Premium and ownership, then refreshes activity for that competitor, not a new discovery or immediate pricing run, with the existing ten-minute cooldown. The UI explains this scope. Free users can add and remove companies; paid data remains server-gated.
