# Composer source and storage guide

Where the code lives, where each kind of data is stored, and how a request moves through the AWS stack. Written 29 November 2026. Account IDs are omitted.

## 1. Source map

| Path | What it is |
| --- | --- |
| `dist/` | The buildless browser app (vanilla JS modules, served as-is). Local-only by default. |
| `dist/index.html`, `app.js` | Page shell and main controller: form, rendering, playback, export. |
| `dist/core.js` | Notation engine: swara / solfege / Western conversion, scales, MusicXML, MIDI. |
| `dist/arrangement.js`, `arrangement-ui.js` | Sections, repeats and play order (`buildPerformance`). |
| `dist/score-layout.js`, `score-theme.js` | Bar layout, scroll-follow, note highlight. |
| `dist/instrument.js`, `dist/samples/violin/` | Playback voice: sampled violin (MIDI 55-96) with a synth fallback. |
| `dist/composition-library.js`, `library-ui.js` | Projects and compositions (local library UI). |
| `dist/cloud-session.js`, `cloud-config.js` | Loads cloud sign-in only when `cloud-config.js` says `enabled:true`. |
| `aws/frontend/` | Bundled by esbuild into the site: `cloud-auth.js` (Cognito/Google sign-in), `remote-library.js` (API client), `public-view.js` (signed-out viewing). |
| `aws/backend/` | Lambda code: `index.mjs` (entry/routing), `domain.mjs` (business rules and public service), `store.mjs` (DynamoDB), `ingest.mjs` (SQS to S3). |
| `aws/stack.mjs` | Generates the CloudFormation template (all AWS resources). |
| `aws/analytics/queries.sql` | Athena queries over the S3 data lake. |
| `scripts/build-aws.mjs` | Builds `.aws-build/` (site, Lambda ZIPs, template). |
| `scripts/deploy-aws.mjs` | Creates the change set; `--apply` executes it and publishes to Amplify. |
| `.github/workflows/aws.yml` | CI: test and build on push/PR. Deployment is disabled by default. |
| `tests/` | `node --test` suite (96 tests). |
| `CLAUDE.md`, `HANDOFF.md`, `docs/` | Rules, state, deployment guide, journal, learning plan. |

Commands: `npm ci`, `npm test`, `npm run build:aws`, `npm run aws:deploy -- ... [--apply]`. Use Node 22+.

## 2. Request flow

```mermaid
flowchart LR
  B[Browser<br/>composerstudio.net] -->|static files| A[Amplify Hosting<br/>CloudFront + S3 managed by Amplify]
  B -->|Google sign-in| C[Cognito user pool<br/>hosted UI + Google IdP]
  B -->|JWT in Authorization header| G[API Gateway HTTP API<br/>JWT authorizer]
  B -->|GET /public/... no token| G
  G --> L[Lambda ApiFunction]
  L --> D[(DynamoDB table)]
  L -->|feature events| Q[SQS queue]
  Q --> I[Lambda IngestFunction]
  I --> S[(S3 data lake<br/>gzip JSON)]
  S --> GL[Glue table] --> AT[Athena workgroup]
```

Key points:
- Ownership comes from the verified JWT `sub`, never from request bodies. Public routes (`GET /public/{username}[/{id}]`) have no authorizer, are read-only and return only whitelisted score fields.
- Analytics events omit composition text, titles, composer names and email. Hashed user IDs are pseudonymous, not anonymous. Public views emit no events.

## 3. Where data is stored

| Data | Location | Shape | Retained on stack delete? |
| --- | --- | --- | --- |
| Website files | Amplify Hosting (deployed from the build ZIP) | `index.html`, JS, CSS, samples | Amplify app is part of the stack |
| Users and sign-in | Cognito user pool `composer-dev-users` | Google-federated identities | Yes (`Retain`, deletion protection) |
| Username claims | DynamoDB | `PK=HANDLE#<username>`, `SK=CLAIM`, `userId` | Yes |
| User profile | DynamoDB | `PK=USER#<sub>`, `SK=PROFILE` | Yes |
| Projects | DynamoDB | `PK=USER#<sub>`, `SK=PROJECT#<id>` | Yes |
| Compositions | DynamoDB | `PK=USER#<sub>`, `SK=COMPOSITION#<id>`, `data.score`, `data.revision` | Yes |
| Usage events | S3 lake bucket | `raw/events/dt=YYYY-MM-DD/<event_id>.json.gz` (NDJSON, gzip) | Yes (private bucket) |
| Lambda code ZIPs | S3 artifact bucket (private, versioned) | created by the deploy script | Yes |
| Google client secret | Secrets Manager `composer/dev/google-oauth` (us-east-1) | never in source or browser config | n/a |
| Logs | CloudWatch log groups (3) | Lambda/API logs | Per log retention |
| Alerts and budget | SNS topic, 2 CloudWatch alarms, AWS Budget (USD 20 notifications) | | |
| Local-only mode | Browser `localStorage` (draft key `carnatic-etudes-score-v1`, library) | per browser | n/a |

Notes:
- DynamoDB uses on-demand billing and a single-table design: one partition per user (`USER#...`) holds profile, projects and compositions, so one Query returns a user's library. Writes use conditional revisions (optimistic locking). Username claims use a transaction so two users cannot take the same name.
- While viewing someone else's public composition, the app uses in-memory storage so it never overwrites your own local drafts.
- A stray secret of the same name exists in us-east-2 and is unused; delete it only after you decide.

## 4. Exploring further

1. `aws/stack.mjs`: read the `Resources` object top to bottom (retained helper first). Then `npm run build:aws` and open `.aws-build/template.json`.
2. `aws/backend/domain.mjs`: routes, validation, `checkedScore`, `createPublicService`.
3. `aws/backend/store.mjs`: DynamoDB key patterns and transactions.
4. `aws/backend/ingest.mjs`: SQS batch to S3 with idempotent `IfNoneMatch:'*'` writes.
5. `aws/analytics/queries.sql`: try these in Athena after events accumulate.
6. CloudShell commands to look at real data (read-only):
   - `aws dynamodb scan --table-name <table> --select COUNT --region us-east-1`
   - `aws s3 ls s3://<lake-bucket>/raw/events/ --recursive | head`
   - `aws cloudformation describe-stack-resources --stack-name composer-dev --region us-east-1`
   Find table and bucket names in the stack outputs/resources.
