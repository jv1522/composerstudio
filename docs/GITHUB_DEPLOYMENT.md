# GitHub and AWS deployment

GitHub will hold the source. The first release can be deployed from AWS CloudShell. Later pushes to main can run the same deployment through GitHub Actions.

## Put the source in your repository

Extract Composer-GitHub-Source.zip. Create your own repository and push the contents of its composer folder so package.json, dist, aws, scripts, tests, docs and .github are at the repository root. Keep .github and .gitignore included even if your file browser hides dotfiles. The archive contains source and a lockfile; it excludes Git history, credentials, installed dependencies, build output and the previous hosting platform's metadata.

After pushing, share the repository URL so the AWS trust policy can be restricted to that exact repository. Private repositories require GitHub authentication when cloned; never paste a GitHub token into chat or embed it in a clone URL.

## First release from CloudShell

Complete the non-root AWS sign-in setup first. The current account plan is FREE; creating an AWS Organization can change it to paid, so do not enable Organizations as part of this bootstrap.

Clone your repository in CloudShell and follow AWS_DEPLOYMENT.md. For a public repository the clone URL has this form, with your actual owner and repository name substituted:

```bash
git clone https://github.com/YOUR_OWNER/YOUR_REPOSITORY.git composer
cd composer
npm ci
npm test
npm run aws:deploy -- --check --region us-east-1
```

Use Node 22 or newer for this project. Google OAuth registration, its Secrets Manager secret, the alert email and chosen monthly budget must be configured before the actual deploy command. The --check command only reports identity and callback information. It does not create the application stack.

## Included workflow

.github/workflows/aws.yml runs tests and builds on pull requests and pushes to main. It also supports a manual Run workflow action. CI has no AWS credentials.

The deployment job remains disabled until the repository variable AWS_DEPLOY_ENABLED is set to true. Once enabled, successful checks on main are followed by a deployment. A pull request or manual run from another branch cannot trigger this deployment job. One deployment runs at a time; a new push does not cancel a deployment already changing infrastructure.

The workflow file is prepared but has not yet run in your GitHub account. Local tests and a local build do not prove that GitHub authentication or an AWS deployment will succeed.

## Connect GitHub to AWS

Use a dedicated AWS deployment role and GitHub's OIDC provider. GitHub requests short-lived credentials for each deployment; AWS access keys are not stored in GitHub.

An administrator must register the OIDC provider https://token.actions.githubusercontent.com with audience sts.amazonaws.com, then create a role whose trust policy restricts both audience and subject. For this workflow, the required subject is:

```text
repo:YOUR_OWNER/YOUR_REPOSITORY:ref:refs/heads/main
```

Use exact matches for the audience and subject. Do not trust every GitHub repository or every branch. If you later add a GitHub environment to the job, the OIDC subject format changes; update the trust policy and environment protections together.

The role also needs deployment permissions for the stack's resources and permission to read the one Google OAuth secret. A trust policy decides who may assume the role; a permissions policy decides what the role may do. We will prepare the specific role once the repository and account details are known. No role or provider is created by merely uploading this code.

Set these under repository Settings > Secrets and variables > Actions:

| Type | Name | Value |
| --- | --- | --- |
| Variable | AWS_DEPLOY_ENABLED | Leave unset initially; set to true only after the account and role are ready |
| Variable | AWS_DEPLOY_ROLE_ARN | ARN of the dedicated GitHub deployment role |
| Variable | AWS_REGION | us-east-1 initially |
| Variable | AWS_STACK | composer-dev initially, matching the first deployed stack |
| Variable | GOOGLE_CLIENT_ID | Public Google web OAuth client ID |
| Variable | GOOGLE_SECRET_ARN | ARN of the AWS Secrets Manager secret, not the secret value |
| Variable | AWS_BUDGET_LIMIT | Your chosen monthly alert threshold in USD |
| Secret | AWS_ALERT_EMAIL | Email to receive budget and operational alerts |

The actual Google client secret remains in AWS Secrets Manager under client_secret. Changing a budget alert does not cap spending. Keep AWS_DEPLOY_ENABLED unset until configuration is complete. The deployment creates metered AWS resources.

Protect main with reviews and required checks before inviting collaborators. The workflow currently uses official action release tags; pin them to reviewed full commit SHAs when establishing the production supply-chain policy.

## Continue with Claude Code

Read CLAUDE.md and HANDOFF.md before making changes. Keep DEPLOYMENT_JOURNAL.md updated after every confirmed action, including failed commands and their fixes. GitHub source changes should go through tests and review before enabling deployments.

Official OIDC reference: https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws
