# Learn AWS data engineering by shipping Composer

Goal: operate a working product, explain its data pipeline, and prepare for AWS Certified Data Engineer – Associate (DEA-C01). Plan for roughly 8–12 weeks at 5–7 hours per week; adjust after the first labs. Completion alone is not an exam-readiness guarantee.

The official guide currently weights ingestion/transformation 34%, storage 26%, operations/support 22%, and security/governance 18%.

| Stage | Build and operate | Explain without notes | Evidence to keep |
| --- | --- | --- | --- |
| 1. Account and first release | MFA, role-based CLI access, one region, budget, CloudFormation, Amplify, Google/Cognito, private saves | Root versus role; authentication versus authorization; deployment rollback | Successful sign-in and cross-account isolation test; diagram and cost baseline |
| 2. Data modeling | Inspect DynamoDB PK/SK access patterns, conditional revisions, PITR, S3 encryption/versioning | Query versus Scan; hot partitions; relational alternatives; recovery point versus recovery time | Demonstrate a stale-save conflict and restore a disposable table backup |
| 3. Reliable ingestion | Trace an event API → SQS → Lambda → S3; replay a duplicate; send a bad message to a sandbox queue/DLQ | At-least-once delivery, visibility timeout, idempotency, partial failure, event versus processing time | One logical S3 object after replay; DLQ alert and safe redrive |
| 4. SQL and catalog | Glue Catalog plus Athena queries in aws/analytics/queries.sql | Schema-on-read; partitions and projection; why event counts differ from current composition counts | Daily users, scale usage, input-system usage; query bytes scanned |
| 5. Transformation | CTAS JSON → Parquet; deduplicate; compare scans; then write the same job in Glue PySpark | Columnar formats, compression, partition pruning, small files, schema evolution, bookmarks | Equivalent raw/curated row counts; measured scan reduction; quarantine bad records |
| 6. Orchestration and quality | Add an on-demand Step Functions workflow, then EventBridge scheduling after validation; quality checks and failure notifications | Retry/backoff, backfills, late data, watermarks, idempotent job outputs | Replay a date range; fail a quality check; recover without duplicate facts |
| 7. Security and governance | Least-privilege analyst role, KMS lab, CloudTrail, retention/deletion procedure; optional Lake Formation sandbox | Encryption keys, IAM/resource policies, audit versus app logs, pseudonymous data and erasure | Analyst cannot read private compositions; access-denied test and documented deletion scope |
| 8. Exam breadth and readiness | Study Redshift, DMS/CDC, Kinesis/Firehose, MSK, EMR, MWAA, RDS, networking and migration tradeoffs | Select services from requirements for latency, volume, reliability and cost | Official practice assessment; close every weak domain with a scenario/lab |

## How we work through each stage

Before a deployment, predict the behavior, sketch the access pattern, and estimate the bill. Make the change together, inspect actual AWS evidence, deliberately test one failure in a sandbox, and write a short explanation in your own words. Keep production data out of destructive labs.

For every service, answer: What problem does it solve? Why this service? What breaks? How is it secured? What drives cost? How would you recover?

## First session: account and release

1. Finish the AWS account yourself and enable root MFA. Use root for account-only tasks.
2. Set the monthly learning budget and email alerts. Budget alerts do not cap spending.
3. Create role-based deployment access through IAM Identity Center where available. Use the console role in CloudShell; a local CLI SSO profile is optional. No long-lived root keys.
4. Use us-east-1 initially unless you have a data residency requirement.
5. Follow AWS_DEPLOYMENT.md to register Google login, create a change set, deploy, and verify two users cannot access each other's compositions.
6. Inspect one saved record in DynamoDB and one event in S3; explain the difference between operational records and analytics events.

## What ships first and what remains a lab

The initial stack creates the app, raw ingestion pipeline, Glue metadata, Athena workgroup, logs, alarms and budget. Glue ETL jobs, Spark workers, Step Functions schedules, Redshift clusters, EMR and MSK are not provisioned by the initial stack. Add one lab at a time and remove paid lab resources after recording results.

The product uses Amplify and Cognito for practical delivery, but they are not the main focus of the data engineering exam. Most preparation effort should go into data pipelines, storage, SQL, reliability, security and the broader service comparisons.

## Sources

- Official exam guide: https://docs.aws.amazon.com/aws-certification/latest/data-engineer-associate-01.html?trk=public_profile_see-credential
- In-scope services: https://docs.aws.amazon.com/aws-certification/latest/data-engineer-associate-01/dea-01-in-scope-services.html
- Certification and official prep: https://aws.amazon.com/certification/certified-data-engineer-associate/

Reviewed November 29, 2026. Recheck the official exam guide before booking an exam.
