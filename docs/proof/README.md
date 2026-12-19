# Amplify skill evidence

The AWS Agent Toolkit aws-amplify skill guided the Gen 3 backend, authentication, migration, row-level access and deployment checks. The local installation reported version 3. See the [installation record](skill.txt), [database access checks](01-rls-check.txt), [configuration](../../amplify.jsonc), [migrations](../../migrations) and [reproduction instructions](../../README.md).

The release review used the skill’s local run, backend deployment, deployment and secret-management references. The local run supplies the frontend with its backend endpoint and publishable key. The deployment instructions keep the OpenRouter secret on the server.

## Amplify in Claude Code

These frames come from the December 12, 2026 recording of Scheme Claim Desk. The [AWS Agent Toolkit installation record](skill.txt) from December 19 also lists the skill for Claude Code.

**00:06** — Filtering the skills list for AWS shows `aws-amplify` in the project session.

![Claude Code skill list filtered to aws-amplify](01-skill-listed.png)

**00:46** — Claude Code loads the skill and reads its AWS integration guide while preparing a deployment with AI disabled. The [live application](https://scheme-claim-desk.amplify.app) was deployed later.

![Claude Code shows Loaded skill and reads integration-aws.md in scheme-claim-desk](02-skill-in-use.png)

## Review the evidence

- [Daily check and source clause](invoice-evidence.png) shows the seeded invoice from the walkthrough.
- [Live extraction check](ai-check.txt) records the verified and transcribed fields, manual decisions, token usage and mapping outcomes.
- [Browser checks](browser-checks.txt) record the local production build results. Demo identities and local addresses are omitted.

The December 19 release check packaged a clean install with the Amplify Gen 3 Next.js adapter. Local results do not establish cloud availability.
