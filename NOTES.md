# Notes

## Decisions
- 2026-12-11: Started from claim-coach's Gen 3 scaffold, auth, storage helpers and quote verifier. Copied files only, no history.
- 2026-12-11: pnpm instead of claim-coach's npm. `amplify.jsonc` installs pnpm before `pnpm install --frozen-lockfile`; unverified until Deploy 1.
- 2026-12-11: Verifier: the first pass is an exact match after normalisation. If it fails, a second pass drops hyphens that sit between two letters, on both sides, so "non-returnable" and "nonreturnable" match whichever way the extractor or a line break split the word. A hyphen between digits is never dropped, so "10-15" never matches "1015". Apostrophe look-alikes (U+02BC, U+00B4, backtick) and dashes (U+2012 to U+2015, U+2212) fold to the ASCII characters.
- 2026-12-11: Rule engine (`src/engine`, pure TypeScript, no I/O). Money is integer paise and percentages are basis points. Rounding is half up, line by line. A slab rate applies to the retailer's whole monthly value of covered SKUs (a cliff, not marginal), and a total exactly at a slab's minimum earns that slab. The benefit a brand can be asked to pay for a line is the smaller of what was given and what the rule allows, so an over-given discount is flagged and never claimed. A line that two schemes both cover is `not_evaluated` with reason `overlapping_schemes` instead of guessing how they combine. A free-goods rule whose free SKU differs from the bought SKU is `not_evaluated` too. A discount of up to ₹1 per line either way counts as a match (`ROUNDING_TOLERANCE_PAISE`). Free goods are compared in whole units.
- 2026-12-11: Tenancy. `tenant` and `membership` are written only by the server (service role). Every other table has `tenant_id` and policies that check the caller's membership by reading `membership` as the caller, so no `SECURITY DEFINER` helper is needed. Child tables use composite foreign keys `(tenant_id, parent_id)`, so a row can never point at another tenant's parent, whatever the policies say. Confirmed rule versions are frozen by a trigger that even the service role cannot get around, and by a delete policy that excludes them.
- 2026-12-11: AI quota is one plpgsql function, `consume_ai_run(user, user_limit, global_limit)`, that locks the global row and then the user row before reading them, so parallel callers cannot pass a limit. It counts nothing when it refuses. The day is the IST calendar day. Defaults are 15 per user and 150 for the app a day, set by `AI_USER_DAILY_LIMIT` and `AI_GLOBAL_DAILY_LIMIT`.

## Aha moments

## Costs
| Date | Amplify | Bedrock | S3 | Other | Notes |
|---|---|---|---|---|---|
| 2026-12-11 | Eight migrations: tenancy, catalogue, circulars and rule versions, invoices, evaluation, claims, AI call log and quota, FK indexes. Applied locally and linted | `aws amplifygen3 local migration create --description ...` (x8), `local run`, `local migration apply`, `local db lint --level error`, `local db lint --level performance` | see git log | `migrations/` |
| 2026-12-11 | Tenant isolation checked through the Data API as three users and the service role | `pnpm rls-check` (read `backend-auth-grants-rls.md`, `backend-auth-policies.md`, `backend-migrations-create.md`) | see git log | `docs/proof/01-rls-check.txt` |

## Proof (aws-amplify skill in the AWS Agent Toolkit)
| Date | Task | Commands run | Commit | Evidence file |
|---|---|---|---|---|
