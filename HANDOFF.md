# Composer handoff

## Goal

Deploy Composer as an independent AWS site with Google-only sign-in, private projects and compositions, chosen usernames and analytics. Later, violinvanga.com can link to the product. Learn practical AWS data engineering alongside the deployment, aligned with Data Engineer Associate exam topics.

## Confirmed account results

In AWS CloudShell the owner ran:

```text
aws sts get-caller-identity --query Arn --output text
arn:aws:iam::xxxxxxxxxxxx:root

node --version
v20.20.2

npm --version
10.8.2
```

The user subsequently reported the account plan as FREE. The account number was deliberately masked. The last proposed plan-check command and its explanation are in docs/DEPLOYMENT_JOURNAL.md.

## Work already prepared

The repository includes the app, optional Cognito/Google cloud frontend, JWT-authorized API, private DynamoDB library, SQS ingestion worker, private S3 lake, Glue/Athena definitions, deployment scripts and tests. The existing sheet music features must be preserved. Earlier source preparation recorded 89 passing local tests and template validation; rerun the appropriate checks on your checkout.

The GitHub Actions workflow is included but not enabled for AWS deployment. It runs CI checks and enables deployment only with AWS_DEPLOY_ENABLED=true, a configured OIDC role and the remaining repository configuration. It has not been exercised in the user's GitHub account.

## Next actions

1. Put this source in the owner's GitHub repository and retain the actual repository URL. The owner intends to push it themselves. No repository has been created or connected by this assistant.
2. Set up a non-root AWS deployment identity. Do not create an AWS Organization or change the FREE plan automatically. The proposed initial route is an MFA-protected console IAM user without access keys; any bootstrap administrator permissions must be understood and reduced afterward.
3. Open CloudShell as that identity, verify the caller, prepare Node 22+, clone the owner's repository, install dependencies and run tests.
4. Run npm run aws:deploy -- --check --region us-east-1. This obtains the exact Cognito redirect URI without creating the app stack.
5. Register Google OAuth, store its client secret in AWS Secrets Manager, select an alert email and monthly budget, and prepare the deployment.
6. Deploy, verify two-user isolation, confirm saved compositions across devices and inspect the first analytics events.
7. Configure a dedicated GitHub OIDC deployment role restricted to the actual repository and main. Enable automated deployments only after account and workflow settings are ready.

No app deployment, IAM identity change, Google secret creation, GitHub push or paid-plan change has been confirmed.

## Continue the conversation

Suggested first request for Claude Code:

> Read CLAUDE.md, HANDOFF.md and docs/DEPLOYMENT_JOURNAL.md. Help me continue the AWS deployment from this state, explain each command as I learn, and update the journal after every verified step. Start with the FREE account and non-root identity setup. Keep automatic deployment disabled until AWS and GitHub are configured.

The previous chat does not transfer automatically. These files carry the project context; do not assume any AWS or GitHub authentication transfers with them.
