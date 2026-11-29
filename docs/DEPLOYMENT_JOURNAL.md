# Composer AWS Deployment Journal

Deployment record and practical learning notes

Session date and last update 29 November 2026 | America Detroit

This journal follows Composer from account setup to an AWS release and its analytics pipeline. It records commands, their purpose, reported results, decisions and next actions so the deployment also becomes a practical data engineering learning record.

Current outcome The AWS account and CloudShell are available. The session is using the root identity, the account plan is FREE, and Composer has not yet been deployed to AWS.

## Current state

| Item | Recorded state |
| --- | --- |
| AWS access | User confirmed that the account is ready; CloudShell commands ran successfully. |
| Deployment identity | Root identity reported. A separate deployment sign-in has not been created. |
| Account plan | FREE, confirmed by the user. No billing-plan change has been performed. |
| Node.js | v20.20.2 is installed in the current CloudShell environment. |
| npm | 10.8.2 is installed in the current CloudShell environment. |
| Composer infrastructure | Prepared as source and templates. No Composer application stack deployment has been confirmed. |
| Google sign-in | Planned through Cognito; OAuth registration and configuration are pending. |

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

