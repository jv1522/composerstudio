# Journal study guide (AWS certification notes)

A plain-language walkthrough of `docs/DEPLOYMENT_JOURNAL.md` as of 29 November 2026, with the AWS concept behind each step. Only items the journal marks as confirmed are treated as done.

## Phase 1: Identity and safety (checks 1-7)

| Journal step | What happened | Concept to remember |
| --- | --- | --- |
| Check 1 | `aws sts get-caller-identity` showed `:root` | STS returns the caller. Root is the account owner: never use it for daily work or deployments. |
| Check 4, 6 | `aws freetier get-account-plan-state` returned FREE | The Free plan can auto-upgrade if AWS Organizations is enabled, so we avoided Organizations and IAM Identity Center. |
| Check 5 | ARN became `user/vangadev` | IAM user = separate identity. The deploy script refuses root. |
| Check 6-7 | No access keys; MFA missing, then a passkey added | Least privilege habits: console user with MFA, no long-lived access keys, CloudShell uses your console session credentials. |

Exam angles: IAM users vs roles, MFA types (FIDO2/passkey), root-user best practices, STS, AWS Organizations side effects.

## Phase 2: Prepare the build (checks 2-3, 8-9)

- Node 22 via nvm, `npm ci` (exact lockfile install), `npm test` (92 then 96 tests).
- `npm run aws:deploy -- --check` prints the Cognito redirect URI that Google must allow. It is read-only.
- Concept: CloudShell is a free browser terminal with the AWS CLI and temporary credentials. Redirect URIs are exact-match OAuth security.

## Phase 3: Secrets and decisions (steps 10-12, decision five)

- Google OAuth client created; its secret stored in Secrets Manager (`composer/dev/google-oauth`).
- Mistake and fix: the secret was first created in us-east-2, but the stack is in us-east-1. Secrets, like most services, are regional.
- USD 20 monthly budget plus alert email. An AWS Budget only notifies; it does not cap spend.
- Exam angles: Secrets Manager vs SSM Parameter Store, regional scope, Budgets vs billing alarms vs cost allocation.

## Phase 4: First deployment (steps 13-14)

- The script built artifacts, created a private versioned S3 bucket for the Lambda ZIP, and prepared a CloudFormation **change set** (41 resources, all Add).
- Rerunning with `--apply` executed it. Stack `composer-dev` in us-east-1; site on Amplify.
- Concepts: infrastructure as code, change sets (preview before execute), `DeletionPolicy: Retain` on data resources, stacks, outputs.

What the 41 resources are, by exam domain:
- Compute/API: 2 Lambda functions, IAM roles, HTTP API with JWT authorizer and 8 routes (API Gateway v2).
- Identity: Cognito user pool, domain, app client, Google identity provider, resource server.
- Data: DynamoDB on-demand table (single-table design), S3 data lake bucket.
- Messaging/analytics: 2 SQS queues, Lambda event source mapping, Glue database and table, Athena workgroup.
- Operations: 3 log groups, 2 CloudWatch alarms, SNS topic, Budget.
- Hosting: Amplify app and branch.

## Phase 5: Custom domain (steps 15-21)

- Route 53 Domains was denied on the Free plan (`AccessDeniedException`), so the domain `composerstudio.net` was bought at Squarespace and pointed to Amplify manually.
- The stack gained an optional `CustomDomain` parameter that adds the domain to Cognito callback/logout URLs and API CORS origins. It must be passed on every deploy or it is dropped.
- DNS: ALIAS `@` and CNAME `www` to the CloudFront name, a validation CNAME for the Amplify-managed ACM certificate; DNSSEC off because Squarespace blocks ALIAS with it.
- Troubleshooting lessons: `redirect_mismatch` means the origin is not in Cognito callback URLs; NXDOMAIN and empty answers get negatively cached; test with `curl --resolve` and public resolvers.
- Exam angles: DNS record types, apex/ALIAS vs CNAME, ACM certificate validation, CloudFront, CORS, OAuth 2.0 authorization code flow with PKCE, JWT validation.

## Phase 6: Feature work prepared locally (steps 22+)

Prepared in source and pushed to `main`; the AWS redeploy for these has not been reported as applied:
- Public read-only composition links (`GET /public/...`, no authorizer, whitelisted fields).
- Sampled violin sound, audio-clock-driven highlighting, bar and beat highlighting, stable look-ahead scrolling (frontend only; shipped with the Amplify site).
- The preview change set for the public routes showed 5 changes: Lambda x2 (Modify), Integration (Modify), 2 routes (Add), no replacements. Applying it is pending.

## Still open

1. Apply the pending redeploy (include `--custom-domain composerstudio.net --apply`) and test `/violinvanga` signed out.
2. Confirm the SNS email subscription.
3. Recheck plan is still FREE.
4. Two-account isolation test.
5. GitHub OIDC role restricted to `jv1522/composerstudio` and `main`, then enable Actions deploy.
6. Reduce temporary `vangadev` permissions.
7. Decide on deleting the stray us-east-2 secret.

## Self-quiz

1. Why does `get-caller-identity` come first? What does `:root` imply?
2. Why must the secret region match the stack region?
3. What is the difference between a change set and `--apply`?
4. Why is `DeletionPolicy: Retain` set on DynamoDB, S3 and Cognito?
5. Why can API Gateway serve `GET /public/...` without a JWT authorizer, and what keeps it safe?
6. What does a Budget do versus a hard cap?
7. How does single-table design give one Query per user library?
8. Why did the root domain return no answer even though Amplify showed Available?

See also `docs/SOURCE_AND_STORAGE_GUIDE.md`.
