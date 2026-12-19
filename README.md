# Scheme Claim Desk

A distributor gives a shop 3% off a carton of biscuits. Its purchases qualify for only 2%. The invoice looks normal, but the brand will reimburse ₹26.40 less than the distributor gave away. Scheme Claim Desk catches that difference before dispatch and produces the supporting paperwork for month-end claims.

Built for AWS Amplify Your Ideas · **#commercial-potential**

[Open the live application](https://scheme-claim-desk.amplify.app)

## Try it in two minutes

1. Choose **Try the live demo**. The sample distributor has six confirmed schemes and three months of fictional sales.
2. Open **Daily check → Load six sample invoices**. This only previews the result.
3. Open **Evidence** for **INV-2291**. Compare ₹79.20 given with ₹52.80 allowed, check the retailer’s monthly purchases, and read the source clause.
4. Open **Claims**, choose a claim and download its CSV or Excel support sheet. The one-page summary supports printing to PDF.
5. **Reset sample data** restores your demo. Use fictional files only.

![Invoice INV-2291 with the monthly purchase calculation and highlighted source clause](docs/proof/invoice-evidence.png)

## How it works

- Next.js App Router and TypeScript run on AWS Amplify Gen 3. Amplify manages authentication and Postgres. Tenant membership, row-level policies and composite foreign keys protect distributor boundaries.
- AI drafts terms from English circulars. PDF text and the values in each quoted clause are checked independently. Transcribed images need human review. A person confirms the SKU mapping and the rule version before it affects a claim.
- The [calculation engine](src/engine) uses integer paise, basis points and line-by-line rounding. It supports flat rates, monthly slabs and same-item free goods. Ambiguous overlaps and unsupported schemes remain unresolved.
- Spreadsheet parsing, invoice checks and settlement calculations run in code. Duplicate vouchers are skipped. Additional eligible lines after filing go into a supplementary claim. The app never submits claims or alters the billing system.
- The [sample benchmark](samples/golden.json) covers 3,274 invoice lines, 60 SKUs and 40 retailers with 64 planted discrepancies. These are synthetic test results, not customer savings.

## Run locally

Install Node.js 24, pnpm 12, Docker and the AWS CLI with the amplifygen3 command. Start Docker, then run from the repository root.

```sh
pnpm install --frozen-lockfile
cp .env.example .env
aws amplifygen3 local run
```

Open the frontend URL printed by the CLI. This one command applies migrations and starts Next.js with local credentials. Running a second dev server without those credentials breaks database access. Check GET /api/health for a 200 response.

No model key is required for the seeded demo or manual entry. To try extraction set OPENROUTER_API_KEY in .env before starting. The server sends circular text or images to OpenRouter and its model provider. Optional mapping sends the header and up to eight rows. Keep confidential data out of the demo. Demo uploads never archive the original file. Other original files are retained only when a private S3 bucket is configured. See [.env.example](.env.example).

## Verify

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm audit
```

With the local stack running, use the following checks against a disposable local database. Use an empty OPENROUTER_API_KEY on the server for the deterministic manual-entry checks. Set CHROME_PATH to a Chromium executable if Google Chrome is not at the macOS default path.

```sh
pnpm rls-check
pnpm check:browser
```

The browser suite runs flow-check, intake-check, import-check and demo-check sequentially to avoid concurrent changes to the local database. For a separate live model check, configure the key in .env and run `pnpm ai-check`. This sends fictional samples and incurs provider charges. A photo with no explicit tax basis or deadline should leave those values for a person.

See [deployment and verification](docs/release.md) and [Amplify skill evidence](docs/proof/README.md). Released under the [MIT License](LICENSE).
