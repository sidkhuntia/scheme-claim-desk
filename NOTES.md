# Notes

## Decisions
- 2026-12-11: Started from claim-coach's Gen 3 scaffold, auth, storage helpers and quote verifier. Copied files only, no history.
- 2026-12-11: pnpm instead of claim-coach's npm. `amplify.jsonc` installs pnpm before `pnpm install --frozen-lockfile`; unverified until Deploy 1.
- 2026-12-11: Verifier: the first pass is an exact match after normalisation. If it fails, a second pass drops hyphens that sit between two letters, on both sides, so "non-returnable" and "nonreturnable" match whichever way the extractor or a line break split the word. A hyphen between digits is never dropped, so "10-15" never matches "1015". Apostrophe look-alikes (U+02BC, U+00B4, backtick) and dashes (U+2012 to U+2015, U+2212) fold to the ASCII characters.

## Aha moments

## Costs
| Date | Amplify | Bedrock | S3 | Other | Notes |
|---|---|---|---|---|---|

## Proof (aws-amplify skill in the AWS Agent Toolkit)
| Date | Task | Commands run | Commit | Evidence file |
|---|---|---|---|---|
