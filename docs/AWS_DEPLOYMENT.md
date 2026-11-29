# Deploy Composer to AWS

Prepared November 29, 2026. The source and local build are ready for account configuration. A successful local build is not an AWS deployment; finish the cloud smoke tests below before inviting users.

## What the first release contains

- Independent HTTPS app on Amplify's default domain. A custom product domain can be attached later.
- Google-only sign-in through Cognito using authorization code + PKCE. Browser client has no secret.
- Private projects and compositions in DynamoDB. API ownership always comes from the verified Cognito subject, never a submitted username or user ID.
- Public composition links: `/username` lists a user's compositions and `/username/<id>` opens one, view and play only, without sign-in (read-only `GET /public/...` routes; projects, profile and owner IDs are never returned). Visitors can sign in to save a copy. Existing compositions become readable by anyone with the link.
- Unique username and `/username` workspace (legacy `/u/username` still routes). This is a routing convenience, not a public profile or a tenant authorization boundary. Wildcard subdomains are a later domain/DNS change.
- Revision checks prevent stale writes across tabs/devices. Drafts remain local and are separated by signed-in user; saved projects sync to the cloud.
- Feature metadata through SQS and Lambda into partitioned gzip JSON in private S3. No composition text, composer names, or email addresses are emitted into analytics.
- Glue raw table with date partition projection, Athena workgroup with a 100 MiB per-query limit, logs, DLQ alarm and API error alarm.
- A monthly account-cost budget with 80% actual and 100% forecast email alerts. These are notifications, not a hard spending cap.

## 1. Account and browser access

Use the AWS console and AWS CloudShell to deploy without a local IDE or locally installed AWS tools. Your secure AWS console session supplies CloudShell credentials. Sign-in and MFA stay in AWS; do not paste passwords or keys into chat.

Finish registration, enable root MFA, and create role-based deployment access. Prefer IAM Identity Center and short-lived role sessions. Use root for account setup only; the deployment script rejects root credentials.

Open CloudShell in `us-east-1` unless you have a data residency requirement. Upload the prepared source ZIP through CloudShell's browser upload action; this can be handled through the chat's browser workflow. Extract it into a project folder, then run:

```bash
unzip Composer-AWS-Source.zip -d composer
cd composer
node --version
npm ci
npm test
npm run aws:deploy -- --check --region us-east-1
```

The code requires Node.js 22 or newer and the zip utility. Check CloudShell's current versions before running the build; update the environment if needed. The identity check prints the account, region, stack name and exact Google redirect URI. It makes no resource changes.

CloudShell does not need `aws configure sso` or a named local CLI profile when using its console-provided credentials. The deployment commands below therefore omit `--profile`. If you later deploy from your own computer, install Node.js 22+, zip and AWS CLI v2, configure an SSO profile, and add `--profile composer-dev` to the same commands.

The first deployer needs permissions to create/update this stack's Amplify, Cognito, API Gateway, Lambda, IAM execution roles/pass-role, DynamoDB, S3, SQS, Glue, Athena, Logs, CloudWatch alarms, SNS, Budgets and CloudFormation resources, plus read the one Google secret. Use a dedicated deployment role, not the application's runtime roles. Reduce the deployment role after the first verified deployment; runtime roles in the stack already restrict access to their required resources.

## 2. Register Google sign-in

AWS will host the product and its data. Google OAuth registration is still required for Google account sign-in.

1. Create/select a Google Cloud project solely for the OAuth client. In Google Auth Platform, configure Composer's app name, support email and external audience. Keep the requested scopes to `openid`, `email`, and `profile`.
2. Create a **Web application** OAuth client. Set the authorized redirect URI to the exact URI printed by `--check`:
   `https://composer-dev-ACCOUNT_ID.auth.us-east-1.amazoncognito.com/oauth2/idpresponse`.
3. Configure the authorized origin as that Cognito domain without a path. Follow the current Google Auth Platform requirements for branding, domains, privacy policy and publishing status before inviting external users.
4. In AWS Secrets Manager in `us-east-1`, create an **Other type of secret** with the key `client_secret` and Google's secret as its value. Use the default Secrets Manager encryption key initially. A name such as `composer/dev/google-oauth` is suitable.
5. Keep the Google **client ID** and AWS **secret ARN** for deployment. The secret itself stays in Secrets Manager; do not paste it into chat, source files, CLI arguments, or browser configuration.

The CloudFormation template resolves the secret server-side for Cognito. Cognito's client ID is a different identifier from Google's client ID. The generated browser config contains only public AWS identifiers.

## 3. Inspect and deploy

The following example uses a $20 budget; replace it with your chosen monthly amount and your own alert email. Values in uppercase are placeholders.

```bash
npm run aws:deploy -- \
  --region us-east-1 \
  --google-client-id YOUR_ID.apps.googleusercontent.com \
  --google-secret-arn YOUR_AWS_SECRET_ARN \
  --budget 20 \
  --alert-email YOUR_EMAIL
```

This validates the CloudFormation template, creates a private versioned code-artifact bucket, uploads the Lambda ZIP, and prepares a change set. It does not execute the application stack yet. Inspect the resource changes in the output or CloudFormation console. Rerun the same command with `--apply` to execute the infrastructure changes, generate the cloud browser configuration from stack outputs, upload the app to Amplify and wait for its result.

The script rejects root credentials. CloudShell role credentials, or an optional local SSO profile, are used through the AWS SDK default credential chain. Never place AWS access keys in browser code.

If a stack is in `ROLLBACK_COMPLETE`, inspect the failed resource and fix its cause before deleting/recreating that failed stack. Do not blindly delete a working stack to resolve an update error. Retained data resources need deliberate recovery/import if you recreate a stack.

A new account's Lambda concurrency quota can be lower than the standard quota. The initial stack uses API Gateway throttling and limits queue worker scaling to two concurrent invocations. It does not reserve Lambda concurrency, which avoids the minimum unreserved-pool restriction in new accounts. Review actual throttles and quotas after release; add reserved concurrency once the account quota supports it.

The script writes nonsecret stack outputs to `.aws-state/outputs.json` (gitignored), then builds the enabled site ZIP. The normal `dist/` demo stays browser-local. Uploading `dist/` or an unconfigured build by hand would not enable cloud saving.

## 4. Release checks in real AWS

1. Confirm the SNS subscription email. Open the printed Amplify URL, sign in with Google, claim a username, create a project and save a composition.
2. Sign out and back in. Reopen the composition and verify its notes, section order, scale, composer credit and exports.
3. Use a second device/browser with the same Google user: saved compositions should appear; unsaved local drafts should not.
4. Use a second Google user: their library must start empty, their `/u/username` must differ, and the first user's compositions must not appear. API requests to another user's composition ID must return 404 or fail the ownership lookup.
5. Open the same saved composition in two tabs. Save in one, then try saving stale edits in the other. It must report a conflict. Open the newer composition or save a new copy.
6. In a private window, open `/username` and `/username/<id>` while signed out. The composition must display and play, with no edit controls.
7. Refresh `/username` directly. The app must load its root assets, complete sign-in and show the correct private library.
7. Sign out, including a second tab. Authenticated UI must close; signing in as another Google account must not load the prior account's draft.
8. Save and export a score, then inspect S3 `raw/events/dt=YYYY-MM-DD/` after the queue drains. Run the date-filtered Athena queries. Confirm no score text or email is present.
9. In a disposable environment, replay the same queue event. Its deterministic S3 key must produce one logical object. Poison records should reach the DLQ after retries and trigger the alarm. Do not delete a production queue to test this.
10. Check the first day's usage/costs and CloudWatch errors before inviting more users.

## 5. Existing compositions

Before changing origins, open the current app and choose **Download library backup**. Browser-local data does not automatically move to another domain. In the AWS app, sign in, choose **Restore library backup**, and select that file. Import preserves existing cloud saves and skips identical scores. If interrupted, retry the same backup. Each completed record remains committed; imports are not one large transaction.

## 6. Data and operational boundaries

Composition saves are authoritative in DynamoDB. Analytics enqueueing is best effort: an analytics outage must not fail a user's successful save. Therefore save-event counts are usage estimates, not an accounting ledger. A transactional outbox/DynamoDB Streams pipeline is a later exercise if complete capture is required.

Transport is at least once. The ingestion worker uses deterministic event IDs as object keys with conditional creation; repeated delivery does not create another logical event. Client double clicks or separate actions can still be separate events. Timestamps and partitions come from the server's receipt time; client-provided timestamps cannot choose S3 paths.

S3 encryption uses SSE-S3, queues use SQS-managed encryption, and DynamoDB uses the AWS-managed DynamoDB KMS key plus PITR. The data table, Cognito user pool and S3 lake are retained on stack deletion/replacement. Old S3 object versions expire after 30 days; live raw data currently has no automatic deletion. Set an intentional retention policy before general launch. Deleting a stack does not delete retained data, the artifact bucket, OAuth secret, or all costs.

The API uses JWT authorization with a required API scope, not browser-submitted identity. CORS is restricted to the deployed app origin. Username claims are transactional and unique, and are initially immutable. No public sharing or cross-user collaboration is enabled.

Analytics actor IDs are hashed stable user subjects. They are **pseudonymous**, not anonymous. Limit analyst access to the lake; keep operational compositions in a separate access boundary. Define retention, user export/deletion and privacy notices before a public launch.

The initial stack creates metadata and query capacity controls, not scheduled Glue Spark jobs or continuously running clusters. Athena queries, storage, requests, backups, Secrets Manager, hosting transfer and other metered use can still incur costs. Pricing/free-tier eligibility depends on your account and usage.

## 7. Domain later

Start with `https://main.APP_ID.amplifyapp.com`. Once your domain is ready, attach `composer.violinvanga.com` to Amplify and update Cognito callback/logout URLs, API CORS and the OAuth registration as required. The future main violinvanga.com website can link to this product. A personal wildcard subdomain such as `jnaneswar.composer.violinvanga.com` requires DNS/certificate/routing work; it does not require one AWS stack per user.

## References

- Cognito Google setup: https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-social-idp-google.html
- HTTP API JWT authorization: https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-jwt-authorizer.html
- Amplify manual deployments: https://docs.aws.amazon.com/amplify/latest/userguide/manual-deploys.html
- Learning stages and exam mapping: [AWS_LEARNING_PLAN.md](AWS_LEARNING_PLAN.md)
