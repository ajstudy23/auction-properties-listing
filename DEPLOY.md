# Deployment Guide

All deployment — Lambda code, shared layer, infrastructure changes, and frontend — is done with a single command:

```bash
AWS_PROFILE=satcdc make tf-apply ENV=dev
```

Terraform handles everything: detects code changes via content hashes, rebuilds and deploys Lambdas, updates infrastructure if needed, builds the React app, syncs it to S3, and invalidates CloudFront. If nothing changed, it does nothing.

---

## Prerequisites

| Tool | Version | Install |
|---|---|---|
| AWS CLI | v2+ | `brew install awscli` |
| Terraform | ≥ 1.7 | `brew install terraform` |
| Python | 3.12 | `brew install python@3.12` |
| Node.js | ≥ 20 | `brew install node` |
| zip | any | pre-installed on macOS/Linux |

Configure the AWS profile:
```bash
aws configure --profile satcdc
# Enter: Access Key ID, Secret Access Key, region (ap-south-1), output (json)
```

---

## First-Time Setup

### Step 1 — Bootstrap Terraform state backend

Run once **per AWS account** (each environment lives in its own account) before any `terraform init`. These resources are intentionally outside Terraform's own state.

| Env | Profile | Account |
|---|---|---|
| dev | `satcdc` | `471112765470` |
| prod | `paa` | `981861585198` |

Locking uses native S3 conditional writes (`use_lockfile = true` in `infrastructure/backend.tf`), which requires Terraform >= 1.10. No DynamoDB lock table is needed.

```bash
# Set PROFILE for the account you're bootstrapping: satcdc (dev) or paa (prod)
PROFILE=paa
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text --profile $PROFILE)
BUCKET=auction-properties-tf-state-$ACCOUNT_ID

# S3 state bucket
aws s3api create-bucket \
  --bucket $BUCKET \
  --region ap-south-1 \
  --create-bucket-configuration LocationConstraint=ap-south-1 \
  --profile $PROFILE

aws s3api put-bucket-versioning \
  --bucket $BUCKET \
  --versioning-configuration Status=Enabled \
  --profile $PROFILE

aws s3api put-bucket-encryption \
  --bucket $BUCKET \
  --server-side-encryption-configuration \
    '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"},"BucketKeyEnabled":true}]}' \
  --profile $PROFILE

aws s3api put-public-access-block \
  --bucket $BUCKET \
  --public-access-block-configuration \
    BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true \
  --profile $PROFILE
```

### Step 2 — Configure Google OAuth (optional)

If enabling Google login:

1. Go to Google Cloud Console → APIs & Services → Credentials
2. Create an OAuth 2.0 Client ID (Web application)
3. Add Authorised redirect URI: `https://{cognito-domain}.auth.ap-south-1.amazoncognito.com/oauth2/idpresponse`
4. Note the **Client ID** and **Client Secret**

### Step 3 — Create a secrets tfvars file

Create `infrastructure/secrets.dev.tfvars` (git-ignored):

```hcl
google_oauth_client_id     = "XXXX.apps.googleusercontent.com"
google_oauth_client_secret = "XXXX"
```

If not using Google OAuth:
```hcl
google_oauth_client_id     = ""
google_oauth_client_secret = ""
```

### Step 4 — Initialise Terraform

```bash
AWS_PROFILE=satcdc make tf-init ENV=dev
```

### Step 5 — Deploy

```bash
AWS_PROFILE=satcdc make tf-apply ENV=dev
```

This takes 15–25 minutes on first run (CloudFront distributions take time to provision).

### Step 6 — Seed feature flags

Feature flags must exist in DynamoDB before the app reads them. Run once after first deploy:

```bash
TABLE=auction-properties-dev-table
for FLAG in broker_submissions_enabled user_registration_open google_login_enabled alerts_enabled map_view_enabled; do
  aws dynamodb put-item \
    --table-name "$TABLE" \
    --item "{
      \"PK\": {\"S\": \"CONFIG#FEATURE_FLAGS\"},
      \"SK\": {\"S\": \"FLAG#$FLAG\"},
      \"entity_type\": {\"S\": \"FEATURE_FLAG\"},
      \"flag_name\": {\"S\": \"$FLAG\"},
      \"is_enabled\": {\"BOOL\": true}
    }" \
    --profile satcdc
done
```

### Step 7 — Verify SES domain

SES starts in sandbox mode. To send real emails:

1. AWS Console → Amazon SES → Verified identities → create identity for your domain
2. Add the DKIM CNAME records output by Terraform (`ses_dkim_tokens`) to your DNS
3. Submit a production access request to AWS to exit sandbox mode

### Step 8 — Create the first SUPER_ADMIN user

1. Register on the site (email + password)
2. AWS Console → Cognito → User Pool → Users → find the user
3. Groups → Add user to `SUPER_ADMIN` group
4. Remove from `RETAIL_BUYER` if auto-assigned

---

## Ongoing Deployments

After any code change — backend, frontend, or both:

```bash
AWS_PROFILE=satcdc make tf-apply ENV=dev
```

Terraform detects what changed via content hashes and only updates what's needed. If only frontend files changed, only the `null_resource.frontend_deploy` re-runs. If only a Lambda changed, only that Lambda is updated.

### Standalone frontend deploy

To push a frontend-only change without going through full Terraform:

```bash
AWS_PROFILE=satcdc make frontend-deploy ENV=dev
```

---

## Other Environments

```bash
AWS_PROFILE=satcdc make tf-init ENV=staging
AWS_PROFILE=satcdc make tf-apply ENV=staging

AWS_PROFILE=satcdc make tf-init ENV=prod
AWS_PROFILE=satcdc make tf-apply ENV=prod
```

Each environment is fully isolated — separate table, buckets, Cognito pool, API Gateway stage, and CloudFront distributions.

---

## Make Targets

```
AWS_PROFILE=satcdc make tf-apply ENV=dev   ← deploys everything
AWS_PROFILE=satcdc make tf-plan ENV=dev    ← preview changes
AWS_PROFILE=satcdc make tf-init ENV=dev    ← first-time init

AWS_PROFILE=satcdc make frontend-deploy ENV=dev  ← frontend only
make build-layer                                  ← rebuild Python layer
make lint                                         ← ruff linter
make test                                         ← pytest
make frontend-dev                                 ← local Vite dev server
```

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `tf-init` fails — state backend not found | Run Step 1 above to create S3 bucket and DynamoDB lock table |
| Lambda returns 502 | Check CloudWatch: `/aws/lambda/auction-properties-{env}-{name}` |
| Images not loading | Check CloudFront media distribution is deployed; verify S3 bucket policy allows OAC |
| SES emails not sending | Check SES production access request is approved; verify domain DKIM records in DNS |
| 401 on all API calls | JWT expired — Amplify should auto-refresh; check `api.ts` interceptor |
| Frontend shows wrong API URL | Check `VITE_API_BASE_URL` in `.env.production` — regenerated by `tf-apply` |
| Cognito login fails | Verify `VITE_COGNITO_DOMAIN` includes `https://` prefix |
| Terraform state lock error | Previous apply was interrupted; run `terraform force-unlock <lock_id>` in `infrastructure/` |
