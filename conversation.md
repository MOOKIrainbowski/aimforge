# AimonSite — open items

The per-session development log that used to live here (2026-08-30 to 2026-09-06) was removed on 2026-11-28 at the
owner's request; it remains in git history. Current plans and records: `docs/PLAN.md`, `docs/TASKS.md`,
`docs/handoff/`, `docs/reviews/`.

---

## Still open

**The one step that cannot be done from here**

Run the first statement in `supabase/admin.sql` in the Supabase SQL editor
to make `code.rainbow.ski@gmail.com` an admin. It is written and ready; it
cannot be run from this side, because `is_admin` is reachable only with
database access — which is the entire point of the column grant in
`schema.sql`. The address must have signed in through the app once first, or
the grant comes back with 0 rows. It takes effect on that account's next
page load.

The project itself is up: `schema.sql` is applied (both tables answer
PostgREST) and `core/backend/config.js` is filled in. What has still never
been checked against the real project is the RLS confirmation the README
ends with — the one thing a mocked Supabase cannot answer.

**Open work**

- The local suggestion backend is now unreachable from the UI: it is the
  fallback for a build with no backend configured, and the gate closes over
  it. It is still exercised through the seam by `debug_suggestions.js`.
  Whether to keep it at all is a decision, not an accident.
- Humanoid targets are static figures. PvP will want them moving and
  animated, and the zones sized against a real player model rather than
  against the sphere they replaced.
- The recoil patterns now hold up arithmetically. Whether they *feel*
  right is still a question only play answers.
