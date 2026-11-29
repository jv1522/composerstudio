# Composer project instructions

Composer is a sheet music app bridging Carnatic swaras, movable-do solfege and Western notes. Help the owner ship the app while learning AWS data engineering. Explain the purpose of each AWS command and maintain docs/DEPLOYMENT_JOURNAL.md as work progresses.

## Read first

- HANDOFF.md for current state and next steps.
- docs/DEPLOYMENT_JOURNAL.md for executed commands and reported results.
- docs/AWS_DEPLOYMENT.md for the deployment workflow.
- docs/GITHUB_DEPLOYMENT.md for CI and OIDC setup.
- docs/AWS_LEARNING_PLAN.md for the learning objectives.

## Architecture and checks

- dist is the buildless browser app. It stays local-only by default through dist/cloud-config.js.
- aws/frontend contains the bundled Google/Cognito sign-in and remote library adapter.
- aws/backend contains the authenticated API, DynamoDB store and SQS-to-S3 analytics worker.
- aws/stack.mjs generates the CloudFormation template.
- scripts/build-aws.mjs builds ZIPs; scripts/deploy-aws.mjs deploys the stack and Amplify app.
- npm ci installs locked dependencies; npm test runs the test suite; npm run build:aws prepares artifacts without deploying.
- Use Node 22 or newer for the documented build environment. Keep package-lock.json committed.
- Test security boundaries and meaningful behavior when changing cloud code. Preserve the existing notation and export tests.

## Preserve product behavior

Default tonic D: sa D, ri E, ga F#, ma G, pa A, dha B, ni C#, higher sa D. Relative octave suffixes (+n) and (-n) change pitch by octaves. Sheet labels use octave dots. Changing scale transposes sounds and Western note names while swaras and movable-do names remain fixed. Preserve projects, optional composer credits, sections/repeats, Western navigation marks, antique styling and continuous vector-style print/PDF layout with the studio logo.

## AWS state and controls

At handoff on 29 November 2026, the user reported a FREE account, a root CloudShell caller, Node v20.20.2 and npm 10.8.2. No non-root deployment sign-in, Google OAuth configuration, application stack or AWS release has been confirmed. Recheck the journal for newer results before acting.

- Preserve the Free account plan unless the owner explicitly chooses a plan change. Enabling an AWS Organization can change billing and affect credits; do not enable it automatically.
- Do not run the application deployment using root. Establish a separate deployment identity first. Console IAM bootstrap is the current proposed standalone-account route; prefer federated/scoped role access when feasible without changing the account plan.
- Keep account IDs masked in public notes. Never record passwords, tokens, AWS access keys, Google client secrets or MFA codes in source, logs, chat or the journal.
- Keep the Google client secret in Secrets Manager. Cloud browser config contains public identifiers only.
- The API must derive ownership from verified JWT claims, never submitted user IDs or usernames. Preserve conditional revisions and transactional username claims.
- Analytics must omit composition text, titles, composer names and email. Hashed user subjects are pseudonymous, not anonymous.
- Data resources are retained on stack deletion; never delete a stack or retained data as an automatic error-recovery shortcut.
- GitHub deployment is disabled by default. Restrict the OIDC trust to the exact owner/repository and main branch; do not add static AWS keys.

## Working style

Give short, clear explanations. Make one deployment milestone concrete, verify its result, and update the journal before continuing. Separate prepared code and local checks from actions actually executed in AWS. Record failures honestly; do not mark a pending action complete without evidence.
