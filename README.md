# Scheme Claim Desk

Reads every brand's scheme circular, checks each invoice against it, and builds the claim with proof for every rupee.

Entry for the AWS "Amplify Your Ideas" hackathon (#commercial-potential). Work in progress.

## Run locally

```sh
pnpm install
aws amplifygen3 local run   # needs Docker; prints AMPLIFY_BACKEND_URL and the publishable key
pnpm dev
pnpm lint && pnpm typecheck && pnpm test
```
