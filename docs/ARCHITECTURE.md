# Architecture

Technical architecture for AuctionProperties.in — an AWS-native serverless platform built on ap-south-1 (Mumbai).

---

## Table of Contents

1. [System Overview](#system-overview)
2. [Frontend](#frontend)
3. [API Gateway](#api-gateway)
4. [Lambda Functions](#lambda-functions)
5. [Authentication](#authentication)
6. [DynamoDB](#dynamodb)
7. [S3 and CloudFront](#s3-and-cloudfront)
8. [Media Upload Flow](#media-upload-flow)
9. [Email — SES](#email--ses)
10. [Infrastructure — Terraform](#infrastructure--terraform)
11. [Deployment Pipeline](#deployment-pipeline)
12. [Environments](#environments)
13. [Security](#security)
14. [Observability](#observability)

---

## System Overview

```mermaid
graph TB
    Browser["🌐 Browser\nReact SPA"]

    subgraph CF_FE["CloudFront — Frontend CDN"]
        CFFunc["CloudFront Function\nspa-rewrite"]
    end

    subgraph CF_MEDIA["CloudFront — Media CDN"]
    end

    subgraph S3["S3 Buckets (private, OAC only)"]
        S3FE["auction-properties-{env}-frontend"]
        S3M["auction-properties-{env}-media"]
    end

    subgraph APIGW["API Gateway REST (REGIONAL)"]
        Auth["Cognito Authorizer\n(admin routes only)"]
    end

    subgraph Lambdas["Lambda Functions (Python 3.12 · arm64)"]
        LP["properties\n512MB · 30s"]
        LU["users\n256MB · 15s"]
        LE["enquiries\n256MB · 15s"]
        LS["submissions\n256MB · 15s"]
        LA["admin\n256MB · 20s"]
    end

    subgraph Triggers["Cognito Trigger Lambdas"]
        LPC["post-confirmation\n128MB · 10s"]
        LCA["custom-auth\n128MB · 5s"]
        LSB["ses-bounce\n128MB · 10s"]
    end

    DDB[("DynamoDB\nSingle Table · 9 GSIs")]
    Cognito["Cognito User Pool\nEmail / OTP / Google OAuth"]
    SES["Amazon SES\nTransactional Email"]
    SNS["SNS Topic\nBounce & Complaint Events"]
    Layer["Lambda Layer\nauction-properties-{env}-shared"]

    Browser -->|"HTTPS (static assets)"| CF_FE
    Browser -->|"HTTPS (media)"| CF_MEDIA
    Browser -->|"HTTPS REST"| APIGW
    Browser -->|"PUT presigned URL (direct upload)"| S3M

    CF_FE --> S3FE
    CF_MEDIA --> S3M

    APIGW --> Lambdas
    Lambdas --> DDB
    Lambdas --> S3M
    Lambdas --> SES

    LA --> Cognito
    LU --> Cognito

    Cognito -->|"post-confirmation trigger"| LPC
    Cognito -->|"custom auth challenge"| LCA
    SES -->|"bounce/complaint events"| SNS
    SNS -->|"subscription"| LSB

    LPC --> DDB
    LSB --> DDB

    Layer -.->|"shared code\n(auth, models, dynamodb, s3, ses)"| Lambdas
    Layer -.->|"shared code"| Triggers
```

---

## Frontend

**Stack:** React 18, TypeScript, Vite, Tailwind CSS, React Query, React Router v6, AWS Amplify, Zod, React Hook Form

**Deployment:** S3 (`auction-properties-{env}-frontend`) served via CloudFront with a CloudFront Function (`spa-rewrite`) that rewrites all non-file URIs to `/index.html` at the viewer-request stage.

### Pages and routes

| Route | Page | Auth |
|---|---|---|
| `/` | Home | Public |
| `/properties` | Browse listings | Public |
| `/properties/:state/:city/:slug` | Property detail | Public |
| `/properties/:id` | Property detail (by ID) | Public |
| `/auth/login` | Login | Public |
| `/auth/register` | Register | Public |
| `/auth/callback` | OAuth callback | Public |
| `/about` | About | Public |
| `/how-it-works` | How It Works | Public |
| `/contact` | Contact | Public |
| `/faq` | FAQ | Public |
| `/terms` | Terms of Service | Public |
| `/privacy` | Privacy Policy | Public |
| `/disclaimer` | Disclaimer | Public |
| `/dashboard` | User dashboard | Auth |
| `/saved` | Saved properties | Auth |
| `/enquiries` | My enquiries | Auth |
| `/alerts` | Search alerts | Auth |
| `/profile` | Profile settings | Auth |
| `/broker/submissions` | Broker submissions list | BROKER+ |
| `/broker/submit` | Submit / edit property | BROKER+ |
| `/admin` | Admin dashboard | ADMIN+ |
| `/admin/properties` | Manage properties | ADMIN+ |
| `/admin/properties/new` | Create property | ADMIN+ |
| `/admin/properties/:id/edit` | Edit property | ADMIN+ |
| `/admin/submissions` | Review submissions | ADMIN+ |
| `/admin/enquiries` | Manage enquiries | ADMIN+ |
| `/admin/users` | Manage users | ADMIN+ |
| `/admin/feature-flags` | Feature flags | ADMIN+ |

### State management

| Store | Library | Responsibility |
|---|---|---|
| Server state | React Query | API calls, caching, background refresh, pagination |
| Auth state | Zustand `useAuthStore` | Wraps AWS Amplify session — exposes `user`, `isAuthenticated`, `signOut` |
| Feature flags | Zustand `useFeatureFlagStore` | Fetched once on app load, cached in memory |

### API communication

`frontend/src/lib/api.ts` — Axios instance:
- **Request interceptor:** attaches `Authorization: Bearer <id_token>` from Amplify on every request
- **Response interceptor:** clears auth state and redirects to `/auth/login` on 401

### Environment variables

All generated automatically by `infrastructure/frontend.tf` from live Terraform outputs on every deploy.

| Variable | Source |
|---|---|
| `VITE_API_BASE_URL` | `module.api_gateway.invoke_url/v1` |
| `VITE_COGNITO_USER_POOL_ID` | `module.cognito.user_pool_id` |
| `VITE_COGNITO_CLIENT_ID` | `module.cognito.user_pool_client_id` |
| `VITE_COGNITO_DOMAIN` | `module.cognito.hosted_ui_domain` |
| `VITE_COGNITO_REDIRECT_SIGN_IN` | `https://{frontend_domain}/auth/callback` |
| `VITE_COGNITO_REDIRECT_SIGN_OUT` | `https://{frontend_domain}/` |
| `VITE_MEDIA_CDN` | `https://{media_distribution_domain}` |
| `VITE_ENV` | `dev` / `staging` / `prod` |

---

## API Gateway

**Type:** REST API (not HTTP API — required for Cognito authorizer and usage plans)

**Endpoint type:** REGIONAL

### Routing

Each route proxies all traffic to its Lambda via `{proxy+}` integration (both root and child paths):

| Route prefix | Lambda | API Gateway Auth |
|---|---|---|
| `/v1/properties/{proxy+}` | `lambda_properties` | NONE |
| `/v1/meta/{proxy+}` | `lambda_properties` | NONE |
| `/v1/health` | `lambda_properties` | NONE |
| `/v1/users/{proxy+}` | `lambda_users` | NONE |
| `/v1/enquiries/{proxy+}` | `lambda_enquiries` | NONE |
| `/v1/submissions/{proxy+}` | `lambda_submissions` | NONE |
| `/v1/admin/{proxy+}` | `lambda_admin` | COGNITO_USER_POOLS |
| `/v1/feature-flags/{proxy+}` | `lambda_admin` | NONE |

> **Important:** API Gateway auth is only enforced at the gateway level for `/v1/admin/*`. All other routes have `auth=NONE` — authentication and role checks are enforced entirely inside Lambda code via `@require_auth` and `@require_role` decorators. This is intentional — it allows public endpoints (browse, health) and role-gated endpoints to coexist in the same Lambda without needing multiple authorizers.

### Cognito authorizer

- **Type:** COGNITO_USER_POOLS
- **Identity source:** `method.request.header.Authorization`
- **Cache TTL:** 300 seconds

### Throttling

| Environment | Burst | Rate |
|---|---|---|
| prod | 1000 req | 500 req/sec |
| dev / staging | 100 req | 50 req/sec |

### CORS

`Access-Control-Allow-Origin: *` — all origins allowed at the API Gateway level. The `CORS_ORIGIN` Lambda env var is used by Lambda code for any additional origin checks.

---

## Lambda Functions

All Lambdas: Python 3.12, arm64 architecture, X-Ray active tracing.

Each function has three source files: `handler.py` (Powertools `APIGatewayRestResolver` entry point), `router.py` (route definitions), `service.py` (business logic + DynamoDB).

### API Lambdas

| Function | Memory | Timeout | Responsibilities |
|---|---|---|---|
| `properties` | 512 MB | 30 s | Property CRUD, search/filter across 4 GSIs, media presigned URLs |
| `users` | 256 MB | 15 s | Profiles, saved properties, enquiry history, search alerts |
| `enquiries` | 256 MB | 15 s | Create/update enquiries, admin reply |
| `submissions` | 256 MB | 15 s | Broker submission CRUD, submission media upload |
| `admin` | 256 MB | 20 s | Submission review, enquiry management, stats, feature flags, audit log |

### Trigger Lambdas

| Function | Memory | Timeout | Trigger | Responsibilities |
|---|---|---|---|---|
| `post-confirmation` | 128 MB | 10 s | Cognito post-confirmation | Creates DynamoDB user profile, assigns Cognito group |
| `custom-auth` | 128 MB | 5 s | Cognito custom auth challenge (all 3 phases) | Phone OTP: define + create + verify challenge |
| `ses-bounce` | 128 MB | 10 s | SNS → SES bounce/complaint events | Marks bounced email addresses in DynamoDB |

### Shared Lambda layer

`auction-properties-{env}-shared` — contains all `backend/shared/` modules plus pip-installed dependencies (Pydantic v2, aws-lambda-powertools, ulid, boto3, etc.) compiled for linux/arm64.

### Shared environment variables (all API Lambdas)

```
DYNAMODB_TABLE          auction-properties-{env}-table
MEDIA_BUCKET            auction-properties-{env}-media
MEDIA_CDN_DOMAIN        {media cloudfront domain}
SES_FROM_EMAIL          noreply@{domain}
ALERT_EMAIL             admin@{domain}
ENV                     dev | staging | prod
LOG_LEVEL               DEBUG (dev) | WARNING (prod)
POWERTOOLS_SERVICE_NAME auction-properties
CORS_ORIGIN             https://{frontend cloudfront domain}
```

Admin Lambda additionally gets `COGNITO_USER_POOL_ID`.

### Error handling

All errors are typed exceptions from `shared/exceptions.py`:

| Exception | HTTP | Code |
|---|---|---|
| `ValidationError` | 400 | `VALIDATION_ERROR` |
| `UnauthorizedError` | 401 | `UNAUTHORIZED` |
| `ForbiddenError` | 403 | `FORBIDDEN` |
| `NotFoundError` | 404 | `NOT_FOUND` |
| `ConflictError` | 409 | `CONFLICT` |
| Unhandled | 500 | `INTERNAL_ERROR` |

---

## Authentication

### Auth flow

```mermaid
sequenceDiagram
    actor User
    participant App as React SPA
    participant Cognito as Cognito User Pool
    participant Lambda as Lambda (post-confirmation)
    participant DDB as DynamoDB

    User->>App: Enter email + password
    App->>Cognito: signIn (SRP flow)
    Cognito-->>App: ID token + Access token + Refresh token
    App->>App: Store tokens (Amplify local storage)
    App->>App: initAuth() — read JWT claims, set user state

    Note over App,DDB: On every API request
    App->>App: Get ID token from Amplify
    App->>APIGW: GET /v1/... Bearer {id_token}

    Note over User,DDB: First-time registration
    User->>App: Register (email, password, role)
    App->>Cognito: signUp + confirmSignUp (email OTP)
    Cognito->>Lambda: post-confirmation trigger
    Lambda->>DDB: PutItem USER#{sub} / PROFILE
    Lambda->>Cognito: AdminAddUserToGroup ({role})
```

### Phone OTP flow

```mermaid
sequenceDiagram
    actor User
    participant App as React SPA
    participant Cognito as Cognito User Pool
    participant Lambda as custom-auth Lambda
    participant SNS as Amazon SNS

    User->>App: Enter mobile number (+91XXXXXXXXXX)
    App->>Cognito: signIn (CUSTOM_WITHOUT_SRP)
    Cognito->>Lambda: DefineAuthChallenge
    Lambda-->>Cognito: Issue CUSTOM_CHALLENGE
    Cognito->>Lambda: CreateAuthChallenge
    Lambda->>SNS: Publish 6-digit OTP via SMS
    Lambda-->>Cognito: Store OTP + expiry (5 min)
    Cognito-->>App: Prompt for challenge response

    User->>App: Enter 6-digit OTP
    App->>Cognito: confirmSignIn (OTP)
    Cognito->>Lambda: VerifyAuthChallengeResponse
    Lambda-->>Cognito: Valid / Invalid
    Cognito-->>App: Tokens (success) or error
```

### Cognito User Pool settings

| Setting | Dev | Prod |
|---|---|---|
| Username | Email | Email |
| Auth flows | SRP, Custom (OTP), Refresh | SRP, Custom (OTP), Refresh |
| MFA | Off | Optional (TOTP) |
| Advanced security | AUDIT | ENFORCED |
| Email provider | Cognito default | Amazon SES |
| Deletion protection | Off | Active |
| Google OAuth | Optional | Optional |

**Token lifetimes:** ID token 1 hour · Access token 1 hour · Refresh token 30 days

### Role assignment

Roles are Cognito User Pool groups. The post-confirmation Lambda assigns the user to their requested group on first sign-in.

| Group | Precedence | Default |
|---|---|---|
| `SUPER_ADMIN` | 1 | No |
| `ADMIN` | 2 | No |
| `BROKER` | 3 | No |
| `INVESTOR` | 4 | No |
| `RETAIL_BUYER` | 5 | Yes (new signups) |

When a user belongs to multiple groups, `shared/auth.py` resolves the highest-precedence role from the `cognito:groups` JWT claim.

---

## DynamoDB

Single-table design. All entities share one table with 9 GSIs covering every query pattern. No scans — all reads use key conditions.

**Table name:** `auction-properties-{env}-table`  
**Billing:** On-demand (PAY_PER_REQUEST)  
**Streams:** Enabled (`NEW_AND_OLD_IMAGES`) — for Phase 2 alert matching  
**PITR:** Enabled · **TTL:** `ttl_expiry` attribute · **Deletion protection:** Enabled

See [DATA_MODEL.md](DATA_MODEL.md) for the complete schema, GSI definitions, and access patterns.

---

## S3 and CloudFront

```mermaid
graph LR
    subgraph Public["Public (HTTPS only)"]
        CFfe["CloudFront\nFrontend\ndxi0tkh81hr1h.cloudfront.net"]
        CFmedia["CloudFront\nMedia CDN\nd303uwpncndzed.cloudfront.net"]
    end

    subgraph Private["Private S3 Buckets (OAC, no public access)"]
        S3fe["S3\nauction-properties-{env}-frontend\n(SPA static files)"]
        S3media["S3\nauction-properties-{env}-media\n(images / videos / docs)"]
    end

    Browser -->|"GET static assets"| CFfe
    Browser -->|"GET images / videos"| CFmedia
    Browser -->|"PUT presigned URL\n(direct upload)"| S3media

    CFfe -->|"OAC sigv4"| S3fe
    CFmedia -->|"OAC sigv4"| S3media

    CFfe -.->|"viewer-request\nCloudFront Function:\nspa-rewrite"| CFfe
```

### Frontend CloudFront distribution

| Setting | Value |
|---|---|
| Origin | S3 frontend bucket (regional domain, OAC) |
| Default root object | `index.html` |
| SPA routing | CloudFront Function `spa-rewrite` rewrites non-file URIs → `/index.html` |
| `/index.html` cache | `Managed-CachingDisabled` (always fresh) |
| All other assets | `Managed-CachingOptimized` (long TTL, content-hashed filenames) |
| HTTPS | Redirect HTTP → HTTPS |
| IPv6 | Enabled |
| WAF | Off in dev · AWS Common Rule Set + rate limit (2000 req/IP) in prod |

### Media CloudFront distribution

| Setting | Value |
|---|---|
| Origin | S3 media bucket (regional domain, OAC) |
| Cache policy | `Managed-CachingOptimized` (immutable media files) |
| HTTPS | Redirect HTTP → HTTPS |

### S3 media bucket

- **CORS:** `PUT` and `GET` from any origin (required for browser presigned uploads)
- **Lifecycle:** STANDARD → STANDARD_IA after 90 days → GLACIER after 365 days
- **Versioning:** Enabled

### Media paths

```
s3://auction-properties-{env}-media/
├── images/
│   ├── {property_id}/{filename}
│   └── submissions/{submission_id}/{filename}
├── videos/
│   ├── {property_id}/{filename}
│   └── submissions/{submission_id}/{filename}
└── documents/
    ├── {property_id}/{filename}
    └── submissions/{submission_id}/{filename}
```

---

## Media Upload Flow

Browser uploads bypass Lambda and API Gateway entirely — files go directly to S3 via presigned URLs.

```mermaid
sequenceDiagram
    actor Broker
    participant App as React SPA
    participant APIGW as API Gateway
    participant Lambda as submissions Lambda
    participant DDB as DynamoDB
    participant S3 as S3 media bucket
    participant CF as CloudFront media CDN

    Broker->>App: Select image file
    App->>APIGW: POST /v1/submissions/{id}/images\n{filename, content_type}
    APIGW->>Lambda: Proxy request
    Lambda->>Lambda: Generate presigned PUT URL\n(15-min expiry)
    Lambda-->>App: {upload_url, object_key, expires_in}

    App->>S3: PUT file (direct, presigned URL)\nContent-Type header required
    S3-->>App: 200 OK

    Note over Lambda,DDB: URL stored as CloudFront CDN URL\n(not S3 key) in DynamoDB
    Lambda->>DDB: UpdateItem — append CDN URL\nto submission.images list

    App->>App: Display image\nvia CloudFront URL
    App->>CF: GET https://cdn/{key}
    CF->>S3: Forward (OAC signed)
    S3-->>CF: Image bytes
    CF-->>App: Cached image
```

**Upload expiry times:** images/docs 15 min · videos 30 min · document downloads 1 hour

---

## Email — SES

```mermaid
graph LR
    AdminLambda["admin Lambda"] -->|"SendEmail"| SES
    EnquiriesLambda["enquiries Lambda"] -->|"SendEmail"| SES
    SES -->|"Deliver"| Broker["Broker inbox\n(approval / rejection)"]
    SES -->|"Deliver"| User["User inbox\n(enquiry reply)"]
    SES -->|"Bounce/complaint\nevents"| SNS["SNS Topic\nauction-properties-{env}-ses-events"]
    SNS -->|"Subscription"| SESlambda["ses-bounce Lambda"]
    SESlambda -->|"Mark bounced email"| DDB[("DynamoDB")]
```

**Configuration set:** `auction-properties-{env}-emails` — TLS required, reputation metrics enabled.

**Email types sent:**

| Trigger | Recipient | Content |
|---|---|---|
| Admin approves submission | Broker | Approval notice + link to published property |
| Admin rejects submission | Broker | Rejection reason (admin notes) |
| Admin replies to enquiry | User | Reply message |

**SES setup required:** Domain DKIM records (3 CNAMEs, output by Terraform) must be added to DNS. SES production access (out of sandbox) must be requested from AWS before sending to unverified addresses.

---

## Infrastructure — Terraform

**Working directory:** `infrastructure/`  
**State:** S3 bucket `auction-properties-tf-state-471112765470` · DynamoDB lock table `auction-properties-tf-locks` (both in ap-south-1, bootstrapped manually once)

### Module map

```mermaid
graph TD
    ROOT["main.tf / frontend.tf"]

    ROOT --> MOD_DDB["module: dynamodb\nTable + 9 GSIs + streams + TTL + PITR"]
    ROOT --> MOD_S3["module: s3\nFrontend bucket + Media bucket\nCORS, versioning, lifecycle"]
    ROOT --> MOD_IAM["module: iam\nLambda execution roles\nDynamoDB / S3 / SES / Cognito policies"]
    ROOT --> MOD_SES["module: ses\nDomain identity + DKIM\nConfig set + SNS bounce topic"]
    ROOT --> MOD_CF["module: cloudfront\nFrontend dist + Media dist\nOAC + CloudFront Function + WAF"]
    ROOT --> MOD_COG["module: cognito\nUser pool + App client\nGroups + Trigger Lambdas"]
    ROOT --> MOD_APIGW["module: api_gateway\nREST API + Cognito authorizer\nRoutes + Usage plan + Throttling"]
    ROOT --> MOD_LAMBDA["module: lambda (×8)\narchive_file source hash\nShared layer + env vars"]
    ROOT --> NULL["null_resource:\nfrontend_deploy\nBuild + S3 sync + CF invalidation"]

    MOD_DDB --> MOD_IAM
    MOD_S3 --> MOD_IAM
    MOD_SES --> MOD_IAM
    MOD_CF --> MOD_S3
    MOD_COG --> MOD_LAMBDA
    MOD_APIGW --> MOD_LAMBDA
    MOD_CF --> NULL
    MOD_S3 --> NULL
    MOD_APIGW --> NULL
    MOD_COG --> NULL
```

### IAM policies per Lambda

| Lambda | DynamoDB | S3 Media | SES | Cognito Admin |
|---|:---:|:---:|:---:|:---:|
| properties | R/W | R/W/D | — | — |
| users | R/W | — | — | ✓ |
| enquiries | R/W | — | ✓ | — |
| submissions | R/W | R/W/D | — | — |
| admin | R/W | R/W/D | ✓ | ✓ |
| post-confirmation | R/W | — | — | ✓ |
| ses-bounce | R/W | — | — | — |
| custom-auth | — | — | — | — |

All roles also include CloudWatch Logs and X-Ray permissions.

### SSM Parameter Store

All Lambda environment config is also written to SSM (useful for debugging and external tooling):

```
/auction-properties/{env}/
├── cognito/user-pool-id
├── cognito/app-client-id
├── dynamodb/table-name
├── s3/media-bucket-name
├── s3/frontend-bucket-name
├── cloudfront/media-domain
├── cloudfront/frontend-domain
├── ses/from-address
├── ses/alert-address
└── api/gateway-url
```

Google OAuth credentials are stored as SSM `SecureString`.

---

## Deployment Pipeline

```mermaid
flowchart TD
    CMD["AWS_PROFILE=satcdc make tf-apply ENV=dev"]

    subgraph MAKE["Makefile — pre-step"]
        BL["build-layer\npip install linux/arm64 wheels\ninto backend/layers/shared/python/"]
    end

    subgraph TF["terraform apply"]
        LAYER["aws_lambda_layer_version.shared\nReplaced if source_code_hash changed"]
        FUNCS["aws_lambda_function × 8\nUpdated if source_code_hash changed"]
        INFRA["All other resources\nUpdated only if config changed"]
        NULL["null_resource.frontend_deploy\nRuns if src_hash or any infra output changed"]
    end

    subgraph FRONTEND["Frontend deploy (inside null_resource)"]
        ENV["Write .env.production\nfrom live terraform outputs"]
        BUILD["npm run build"]
        SYNC["aws s3 sync dist/ s3://{bucket}/ --delete"]
        INVAL["aws cloudfront create-invalidation /*"]
    end

    CMD --> BL
    BL --> TF
    LAYER --> FUNCS
    INFRA --> NULL
    FUNCS --> NULL
    NULL --> ENV
    ENV --> BUILD
    BUILD --> SYNC
    SYNC --> INVAL
```

**Smart triggering:** The `null_resource` tracks a SHA256 of every file under `frontend/src/**` plus `package.json` and `vite.config.ts`. If only backend code changed, the frontend step is skipped entirely.

---

## Environments

| Environment | Domain | WAF | MFA | Cognito Security | Log Retention |
|---|---|---|---|---|---|
| `dev` | `dev.auctionproperties.in` | Off | Off | AUDIT | 14 days |
| `staging` | `staging.auctionproperties.in` | On | Optional | ENFORCED | 30 days |
| `prod` | `auctionproperties.in` | On | Optional (TOTP) | ENFORCED | 30 days |

Each environment has completely isolated AWS resources — separate DynamoDB table, S3 buckets, Cognito user pool, API Gateway stage, and CloudFront distributions.

---

## Security

### Defence in depth

```mermaid
graph LR
    Internet -->|"HTTPS only"| WAF["WAF\n(prod)\nAWS Common Rules\n+ Rate limit 2000/IP"]
    WAF --> CF["CloudFront\n(OAC — S3 private)"]
    CF -->|"JWT Bearer token"| APIGW["API Gateway\nCognito authorizer\n(admin routes only)"]
    APIGW --> Lambda["Lambda\n@require_role\n@require_auth\n(all other routes)"]
    Lambda --> DDB["DynamoDB\n(VPC-less, IAM policy\nleast privilege)"]
    Lambda --> S3["S3\n(private, OAC\nor presigned URL)"]
```

| Layer | Control |
|---|---|
| Network | CloudFront + WAF in front of everything — S3 and API Gateway not directly accessible |
| Transport | HTTPS enforced at CloudFront (HTTP → HTTPS redirect) |
| API Gateway | Cognito JWT authorizer on admin routes (300s cache) |
| Lambda | `@require_auth` / `@require_role` decorator on every protected handler |
| S3 | All buckets private — access only via CloudFront OAC or Lambda IAM role |
| Presigned URLs | PUT URLs expire in 15–30 min; document GET URLs expire in 1 hour |
| IAM | Lambda execution roles scoped to minimum required actions |
| Secrets | Google OAuth credentials stored as SSM SecureString |
| State | Terraform state encrypted at rest (S3 AES256) |
| DynamoDB | Deletion protection enabled; PITR enabled |

---

## Observability

### Logging

All Lambdas use `aws-lambda-powertools` structured (JSON) logging.

- **Log groups:** `/aws/lambda/auction-properties-{env}-{function_name}`
- **Retention:** 14 days (dev) · 30 days (staging/prod)
- **Log level:** `DEBUG` in dev · `WARNING` in prod

### Tracing

X-Ray active tracing enabled on all Lambda functions and API Gateway stage.

### Metrics

PowerTools Metrics namespace: `auction-properties`. API Gateway access logs and method-level metrics enabled on all stages.
