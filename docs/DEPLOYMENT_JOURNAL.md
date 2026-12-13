# Composer AWS Deployment Journal

Deployment record and practical learning notes

Session date and last update 29 November 2026 | America Detroit

This journal follows Composer from account setup to an AWS release and its analytics pipeline. It records commands, their purpose, reported results, decisions and next actions so the deployment also becomes a practical data engineering learning record.

Current outcome The AWS account and CloudShell are available. The session is using the root identity, the account plan is FREE, and Composer stack composer-dev was deployed to AWS from CloudShell as vangadev on 29 November 2026 (step fourteen); smoke tests are pending.

## Current state

| Item | Recorded state |
| --- | --- |
| AWS access | User confirmed that the account is ready; CloudShell commands ran successfully. |
| Deployment identity | IAM user vangadev confirmed as the CloudShell caller (non-root). MFA passkey registered (check seven); no access keys. |
| Account plan | FREE, confirmed by the user. No billing-plan change has been performed. |
| Node.js | v20.20.2 system default; v22.23.5 installed via nvm in the deployment session. |
| npm | 10.8.2 is installed in the current CloudShell environment. |
| Composer infrastructure | Stack composer-dev deployed (user-reported script output). Verification pending. |
| Google sign-in | Google OAuth web client created (user-reported, client ID shared in chat). Client secret stored in Secrets Manager in us-east-1 (user-reported). |

## Check one Identify the active AWS caller

Status Completed. The user supplied the terminal command and output.

```text
aws sts get-caller-identity --query Arn --output text
```

Reported output The account number was masked by the user.

```text
arn:aws:iam::xxxxxxxxxxxx:root
```

AWS STS means Security Token Service. get-caller-identity identifies the AWS principal making the request. The --query Arn option uses a JMESPath query to select only the ARN from the response; --output text prints it as plain text.

The final :root identifies the account-owner identity. This command reads identity information and does not create resources, grant permissions or deploy code. The result tells us that we must establish a separate deployment sign-in before running the deployment script.

## Checks two and three Inspect the JavaScript tools

Status Completed. Both versions were supplied in the user terminal transcript.

```text
node --version
```

```text
v20.20.2
```

Node.js runs JavaScript outside a browser. We will use it to run the build, tests and deployment scripts. This command only prints the installed version; it does not install or upgrade Node.js.

```text
npm --version
```

```text
10.8.2
```

npm is the Node.js package manager. The source includes package.json and package-lock.json; later, npm ci will install the dependencies recorded in the lock file. npm --version only checks the tool and does not install packages.

Consequence The current environment has Node 20. The deployment guide targets Node 22 or newer; the Node update is pending and will be handled in the deployment identity session. The Lambda runtime selected in the template is separate from the CloudShell build runtime.

## Check four Determine the AWS account plan

Status Account plan confirmed by the user as FREE. The full terminal transcript for this check was not provided.

Requested read only command This is the command supplied for checking the plan.

```text
aws freetier get-account-plan-state \
  --region us-east-1 \
  --query accountPlanType \
  --output text
```

Reported result FREE

The Free Tier API returns the account plan state. --query accountPlanType selects the FREE or PAID value; --region us-east-1 selects the endpoint region. This command reads billing-plan information and does not upgrade the account.

The plan matters before choosing an identity setup. AWS documents that creating an AWS Organization can automatically upgrade a Free account to a paid plan. An IAM Identity Center organization instance uses AWS Organizations, so we will not enable that organization route during this initial bootstrap.

## Check five Verify the non-root deployment identity

Status Completed. The user supplied the output from CloudShell.

```text
aws sts get-caller-identity --query Arn --output text
```

Reported output The account number was masked by the user.

```text
arn:aws:iam::xxxxxxxxxxxx:user/vangadev
```

The ARN now ends in :user/vangadev instead of :root, so CloudShell is running as an IAM user. This is the separate deployment identity the deploy script requires. The command only reads identity information. MFA status, attached permissions and the absence of access keys were not reported and are not yet verified.

## Check six Plan, MFA, access keys and Node 22

Status Completed. The user reported the outputs in order.

```text
aws freetier get-account-plan-state --region us-east-1 --query accountPlanType --output text
aws iam list-mfa-devices --user-name vangadev --query 'MFADevices[].SerialNumber' --output text
aws iam list-access-keys --user-name vangadev --query 'AccessKeyMetadata[].AccessKeyId' --output text
nvm install 22 && node --version
```

Reported output FREE, empty, empty, v22.23.5

The plan is still FREE. The access-key list is empty, as intended. The MFA list is empty, so vangadev has no MFA device and likely holds broad bootstrap permissions. This is a security gap that must be fixed before deploying. Node 22 is installed through nvm and must be reloaded in new CloudShell sessions with . ~/.nvm/nvm.sh.

## Check seven Enable MFA for the deployment user

Status Completed. The user added a passkey in the console and reported the device listing.

```text
aws iam list-mfa-devices --user-name vangadev --query 'MFADevices[].SerialNumber' --output text
```

Reported output The account number was masked by the user.

```text
arn:aws:iam::xxxxxxxxxxxx:u2f/user/vangadev/<device-name>
```

vangadev now has one FIDO/passkey MFA device, which closes the gap from check six. The device name and ID are omitted from this journal.

## Check eight Clone, install and test in CloudShell

Status Completed. The user reported the test summary; the clone and install output were not shown.

```text
git clone https://github.com/jv1522/composerstudio.git
cd composerstudio
npm ci
npm test
```

Reported result 92 tests, 92 passed, 0 failed, 0 skipped, run with Node 22 as vangadev.

git clone copies the pushed source into CloudShell, npm ci installs the exact dependencies from package-lock.json, and npm test runs the local suite. This confirms that the code runs in the deployment environment. It does not touch AWS resources and does not prove a deployment.

## Check nine Obtain the Cognito redirect URI

Status Completed. The user reported the output.

```text
npm run aws:deploy -- --check --region us-east-1
```

Reported result Account masked, region us-east-1, stack composer-dev, and a Google redirect URI of the form below. The domain prefix contains digits tied to the account, so it is masked here.

```text
https://composer-dev-<masked>.auth.us-east-1.amazoncognito.com/oauth2/idpresponse
```

The check is read-only and created no stack or resources. The redirect URI is where Google returns users to Cognito after sign-in; Google OAuth must list it exactly.

## Step ten Create the Google OAuth client

Status Completed per user report; the Google console steps were not independently verified.

The user created a Web application OAuth client and supplied its client ID. The client ID is a public identifier and is not recorded here. The client secret was not shared. Its Secrets Manager storage, the secret ARN, the alert email and the monthly budget are pending.

## Step eleven Store the Google client secret

Status Corrected. The first secret was created in the wrong region; a us-east-1 secret was then reported.

The user reported a secret named composer/dev/google-oauth whose ARN is in us-east-2. The stack and Cognito are in us-east-1, and the template resolves the secret server-side in the stack's region, so this secret will not work for the deployment. The secret value was not shared. A replacement in us-east-1 is required. The us-east-2 copy is left untouched until the owner decides whether to remove it.

## Step twelve Secret recreated in us-east-1

Status Completed per user report; the secret value was not shown or verified.

The user reported a replacement secret named composer/dev/google-oauth in us-east-1 (ARN masked here). Its region now matches the stack. The alert email and monthly budget are still pending.

## Decision five Alert email and budget

Status Decided by the user.

The deploy script requires an alert email and a monthly budget. The user chose a USD 20 monthly budget and supplied an alert email, which is not recorded here. The user will observe usage for about three months before changing the budget and will pay AWS month to month. The budget sends notifications only and does not cap spending.

## Step thirteen Prepare the CloudFormation change set

Status Completed per user report. Application infrastructure has NOT been deployed.

```text
npm run aws:deploy -- --region us-east-1 --google-client-id <id> --google-secret-arn <arn> --budget 20 --alert-email <email>
```

Reported result The artifacts were built. A private artifact bucket and the code ZIP were created, and change set composer-1795988274752 for stack composer-dev was prepared. It lists 41 resources, all Add with no replacements: Amplify app and branch; Cognito user pool, domain, client, Google identity provider, resource server and login branding; HTTP API with 8 routes, authorizer and stage; two Lambda functions with IAM roles and an SQS event mapping; DynamoDB table; two SQS queues; S3 lake bucket and policy; Glue database and table; Athena workgroup; three log groups; two CloudWatch alarms; an SNS topic; and a monthly budget.

A change set is a CloudFormation preview. Nothing in it runs until the script is rerun with --apply. Review for the Free plan is pending, including whether Amplify, Budgets or Cognito managed login branding have restrictions or charges.

## Step fourteen Apply the change set and deploy the site

Status Deployment reported by the script. Behavior is not yet verified.

The same aws:deploy command was rerun with --apply. The user reported the script output: Composer deployed at https://main.d2rcrv40le2xfp.amplifyapp.com, followed by a prompt to confirm the SNS email subscription and run the two-account smoke test. The user did not state whether the Free plan restrictions review was completed before applying, and the account plan has not been rechecked since the deployment.

Pending checks: confirm the SNS subscription email, recheck the account plan is still FREE, sign in with Google, claim a username, save a composition, verify a second device and a second Google account, and review the first day's costs.

## Step fifteen Smoke test and custom URL preparation

Status The user reported the deployed app works as expected (no details of each check). Account plan recheck and SNS confirmation were not reported.

The user wants composer.studio/violinvanga and does not own composer.studio yet. Prepared locally and not yet deployed: workspaces route as /username (legacy /u/username still works) through an Amplify single-page rewrite for paths without a dot, and more reserved names (including u, vendor, assets) block conflicting usernames. Tests: 92 of 92 pass on Node 22. The existing deployment still serves /u/username until the stack is updated.

Still required for the custom domain: register the domain, associate it with the Amplify app, and update Cognito callback and logout URLs, API CORS origins, the Google OAuth authorized origins and the stack, since these currently use the Amplify default domain.

## Step sixteen Route 53 domain registration blocked on the Free plan

Status Failed, as reported by the user. No domain was purchased and no plan change was made.

```text
aws route53domains check-domain-availability --region us-east-1 --domain-name composer.studio
aws route53domains list-prices --region us-east-1 --tld studio
```

Both returned AccessDeniedException: Free Tier accounts are not supported for this service. The Route 53 Domains API is unavailable on the FREE plan, so the registration cannot happen in this account without a paid plan. Decision pending: register composer.studio with an external registrar and keep the FREE plan, or choose to upgrade. Whether Route 53 hosted zones and Amplify custom domains work on the Free plan has not been tested.

## Step seventeen Domain registered and stack prepared for it

Status Registration reported by the user via a registrar screenshot; stack change prepared locally and NOT deployed.

The user registered composerstudio.net at Squarespace (not Route 53, which is unavailable on the Free plan). The screenshot shows auto-renew on, WHOIS privacy on, domain lock on, a USD 20 renewal and an Action Required badge, which usually means an ICANN contact-email verification is pending. Not yet confirmed: that verification, DNS control and the Amplify domain association.

Prepared: an optional CustomDomain stack parameter adds https://composerstudio.net to the Cognito callback and logout URLs and the API CORS origins; the deploy script accepts --custom-domain. The change must be passed on every deploy, or the domain is dropped. Tests: 93 of 93 pass on Node 22.

## Step eighteen Redeploy with the custom domain parameter

Status Deployment reported by the script. Change set contents were not shared, so the actual changes are unreviewed.

The deploy command was rerun with --custom-domain composerstudio.net and --apply. The script printed the Amplify default URL as deployed. Not yet verified: that the Cognito client and API CORS now accept the custom origin, the Google OAuth origin, the Amplify domain association and DNS records, and sign-in on composerstudio.net.

## Step nineteen Cognito callback check

Status Verified by the user in CloudShell.

describe-user-pool-client on the browser client showed CallbackURLs and LogoutURLs of https://composerstudio.net/ and the Amplify default URL. This confirms the step eighteen redeploy applied the custom domain to Cognito. An earlier redirect_mismatch error on the Cognito sign-in page came from starting sign-in on an origin that was not in this list, such as www.

## Step twenty Amplify custom domain and Squarespace DNS

Status Reported by the user from the Amplify console and Squarespace; public DNS and HTTPS verified by the assistant with dig and curl.

- The domain was added to Amplify with manual DNS configuration (no Route 53 hosted zone). Amplify issued a managed certificate and showed the domain as Available. Amplify itself redirects www to the root domain.
- Squarespace DNS: the Squarespace Defaults preset conflicted with the Amplify records and was deleted. Domain Connect and Email Security (SPF -all, DMARC reject) presets were kept. Custom records: a certificate validation CNAME, CNAME www to the CloudFront name, and ALIAS @ to the same CloudFront name. DNSSEC is off, which Squarespace requires for ALIAS records.
- Squarespace only showed the root record after a delay. Until then the root had no public answer (NOERROR with zero answers) while www resolved, and browsers cached NXDOMAIN. Once published, public resolvers returned CloudFront addresses and HTTPS on the root returned 200 with the cloud configuration.
- The Amplify rewrites page was also edited by hand to add a www 301. This is not in the stack and the next deploy overwrites it; it is redundant because Amplify already redirects www.

## Step twenty-one Sign-in on the custom domain

Status Reported by the user: the app works at https://composerstudio.net.

An earlier local-only page was a stale browser cache; the default Amplify URL served the real cloud configuration throughout. Not yet verified: the SNS email subscription, the two-account isolation test, the username path /violinvanga, and that the account is still on the FREE plan.

## Step twenty-two: Public composition links (prepared, not deployed)

Prepared locally: read-only `GET /public/{username}` and `/public/{username}/{id}` routes with no authorizer, whitelisted score fields, no owner IDs, projects or profile. UI: `/username` lists shared compositions, `/username/<id>` views and plays, "Copy link" for owners, "Save a copy" after sign-in. Privacy copy updated: compositions are public to anyone with the link (owner decision). Tests pass on Node 22 and a real-browser check against a mock API passed. Not yet deployed to AWS; a redeploy with `--custom-domain composerstudio.net` is pending.

## Step twenty-three: Change set for public links reviewed, playback improvements prepared

Status Change set preview reported by the user; apply NOT reported. Playback work is prepared in source only.

The user reported the change set output for the public-links redeploy: ApiFunction, IngestFunction and Integration modified, PublicRoute0 and PublicRoute1 added, no replacements. Nothing was reported as applied.

Prepared and pushed to main (frontend only; they ship with the next Amplify deploy): a sampled violin voice (FluidR3_GM, MIDI 55-96, attribution in dist/samples/violin/LICENSE.txt), highlighting driven by the audio clock, bar and beat highlighting, and look-ahead scrolling made stable (no up-and-down motion in a Chrome test). Tests: 96 of 96 pass on Node 22.

Study material added: docs/JOURNAL_STUDY_GUIDE.md and docs/SOURCE_AND_STORAGE_GUIDE.md.

## Note Free plan terms from the AWS welcome email

Status Recorded from a screenshot supplied by the user.

The email states: USD 100 in credits with a chance to earn USD 100 more within 6 months; 30+ services with monthly free usage limits; no charges within free plan limits unless the account is upgraded; the plan expires on 29 May 2027 or when credits are used up; and the account upgrades automatically to a paid plan if AWS Organizations or certain other services and offers are used. Before deploying, review which of the stack's services are covered, because the exact list of upgrade triggers was not shown. Budget alerts remain notifications, not a spending cap.

## What has been prepared

- Composer source with Google sign-in integration, a private cloud library API and per-user data handling.

- Infrastructure templates for hosting, identity, application data and a usage analytics pipeline.

- The latest handoff checks recorded 92 passing local tests and a successful AWS artifact build. Earlier infrastructure preparation also passed template validation. These checks do not prove a deployed AWS release or a successful GitHub Actions run.

- A browser-based CloudShell deployment guide, GitHub workflow and setup notes, Claude Code handoff, and a staged AWS data engineering learning plan.

## Decisions and next actions

Decision one Deploy through the AWS console and CloudShell. A local IDE is not required.

Decision two Use a separate identity for deployment. Root is currently available for initial account administration, but the app deployment script rejects root credentials.

Decision three Keep the current FREE plan while setting up access. Leave AWS Organizations disabled for the initial bootstrap.

Decision four Use the owner GitHub repository as the source of truth. Deploy the first release from CloudShell, then enable the included GitHub Actions deployment after its OIDC role and configuration are ready. The owner will push the source; no GitHub push has been confirmed.

Claude Code handoff The source includes CLAUDE.md and HANDOFF.md so another coding session can read the app architecture, confirmed AWS results and next steps. Claude Code installation and authentication have not been performed.

Proposed identity route Create an MFA-protected IAM console user for this standalone-account bootstrap, without access keys. The proposed temporary AdministratorAccess policy grants broad account administration for setup; it is not an application runtime permission. This user and permission assignment have not been created or verified. Federated and scoped role access remain the preferred longer-term direction.

1. Push the provided source to the owner GitHub repository and retain the repository URL.

1. Create the deployment console identity and enable MFA, then sign in using that identity.

1. Open CloudShell and rerun the STS identity check to verify that the caller is no longer root.

1. Prepare Node 22 or newer in the deployment session and clone the owner GitHub repository.

1. Install dependencies, run the local checks and obtain the exact Cognito callback URL.

1. Register Google OAuth, store its client secret in Secrets Manager and select a monthly alert budget.

1. Prepare the CloudFormation changes, deploy the stack and hosting, and verify sign-in and private saves with two users.

## Learning notes

CloudShell is the browser terminal, the AWS CLI sends API requests, and IAM permissions determine which actions those requests can perform. STS tells us which identity is active. Authentication establishes who signed in; authorization determines what that identity may do.

The AWS deployment identity is separate from Composer end users. The deployment identity builds and operates the infrastructure; Google and Cognito will authenticate people saving compositions in the app.

## How this journal will be updated

After each deployment step, append the command or console action, a plain-language explanation, the observed or user-reported result, and its status. Record failures and fixes as well as successes. Keep account numbers masked and omit passwords, access keys, OAuth client secrets, tokens and MFA codes. Planned actions remain pending until a result is confirmed.

## Official references

STS caller identity
https://docs.aws.amazon.com/cli/latest/reference/sts/get-caller-identity.html

Free Tier plan state
https://docs.aws.amazon.com/cli/latest/reference/freetier/get-account-plan-state.html

Identity Center and account implications
https://docs.aws.amazon.com/singlesignon/latest/userguide/enable-identity-center.html

Creating IAM users and credential choices
https://docs.aws.amazon.com/IAM/latest/UserGuide/id_users_create.html

GitHub OIDC for AWS
https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws

Claude Code setup
https://code.claude.com/docs/en/overview

## Prepared, not yet executed: delete composition API

- Code and local tests only (no AWS action taken): `DELETE /compositions/{id}` route, `dynamodb:DeleteItem` on the API role, `DELETE` in CORS. Ownership comes from the verified JWT subject, so one user cannot delete another's composition.
- Needs a stack redeploy (`npm run build:aws`, then the documented deploy) before the Delete button works on the cloud library. Until then the API returns an error.

### Delete API deploy attempt (reported by owner)

The owner ran the deploy with `--apply` from CloudShell as a non-root IAM user. CloudFormation ended in `UPDATE_ROLLBACK_COMPLETE`: inserting `DELETE /compositions/{id}` mid-list renumbered the `Route<n>` logical IDs, so `Route8` tried to create `POST /events`, which already existed (409 ConflictException). The rollback restored the previous state; no data resources were touched. Fix prepared (not yet re-executed): the DELETE route is appended last so existing route logical IDs are unchanged. Re-run the deploy after pulling.
