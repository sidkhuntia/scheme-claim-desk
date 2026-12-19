# Deployment and verification

Use the Amplify Basic plan for the competition. Verify the plan in the console before creating an app. Run the README checks, sign in with the AWS CLI and check the target account, region and app name.

```sh
aws login
aws amplifygen3 app list
# Only for a new app
aws amplifygen3 create
# Enter the provider key at the hidden prompt. Omit for manual entry.
aws amplifygen3 var set OPENROUTER_API_KEY --secret -e preview -e production
aws amplifygen3 deploy -e preview
aws amplifygen3 app get
```

The build service uses amplify.jsonc and applies migrations per environment. Never put secrets in that file. Set the two AI limits in .env.example as needed. For original file retention use a private S3 bucket, block public access, configure expiration, grant the app role only the required object access and set BUCKET_NAME and BUCKET_REGION. Confirm that a saved original can be reopened only within its workspace. Without this integration retain your own originals.

Check the preview URL from the CLI in a clean browser. Verify GET /api/health, sign-up, sign-in, two separate demo sessions, sample reset, daily check, source evidence, a fresh PDF upload and both support sheet formats. Confirm no authentication wall blocks the public landing page. Inspect application logs for errors and check for accidental credentials. Check the rollback target and database backup retention before production.

```sh
aws amplifygen3 deploy -e production
aws amplifygen3 app get
```

Repeat the preview checks on the production URL, including mobile. Record the exact URL, deployment ID and commit. Monitor the public page and health endpoint through February 12, 2027 Pacific time. If the backend pauses, check its status and resume it from the Amplify console. Set billing alerts for AWS and a provider spending limit. Rehearse a database restore in a separate environment before accepting real business data. On regression, restore the last working deployment and check schema compatibility before retrying. Never delete the backend to roll back application code.
