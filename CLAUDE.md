# Claude Code — Project Instructions

This file is automatically read by Claude Code at the start of every session. It contains everything you need to work on this project without being told.

---

## Deployment

**One command deploys everything** — infrastructure, Lambda code, shared layer, and frontend:

```bash
AWS_PROFILE=satcdc make tf-apply ENV=dev
```

- AWS profile is always `satcdc`
- Region is always `ap-south-1` (Mumbai)
- Terraform handles the full stack — never deploy lambdas or frontend separately unless specifically asked

What `tf-apply` does in order:
1. `make build-layer` — pip installs Python deps for linux/arm64 into `backend/layers/shared/python/`
2. `terraform apply` — detects code changes via `source_code_hash`, updates only what changed
3. `null_resource.frontend_deploy` (in `infrastructure/frontend.tf`) — writes `.env.production` from live Terraform outputs, runs `npm run build`, syncs to S3, invalidates CloudFront

**Frontend only** (skips Terraform):
```bash
AWS_PROFILE=satcdc make frontend-deploy ENV=dev
```

**Plan before apply** (preview changes):
```bash
AWS_PROFILE=satcdc make tf-plan ENV=dev
```

**Terraform working directory:** `infrastructure/`

**State backend:** Each environment lives in its own AWS account with its own state bucket in `ap-south-1`:

| Env | Profile | Account | State bucket |
|---|---|---|---|
| dev | `satcdc` | `471112765470` | `auction-properties-tf-state-471112765470` |
| prod | `paa` | `981861585198` | `auction-properties-tf-state-981861585198` |

Locking uses native S3 conditional writes (`use_lockfile = true` in `infrastructure/backend.tf`), requires Terraform >= 1.10 — no DynamoDB lock table. Buckets are bootstrapped manually once per account and are not managed by Terraform. Always pair `AWS_PROFILE=` with the matching `ENV=`.

**Environments:** `dev`, `staging`, `prod` — fully isolated. Always default to `dev` unless told otherwise.

---

## Project Structure

```
/
├── backend/
│   ├── lambdas/
│   │   ├── properties/       # GET /v1/properties/*, /v1/meta/*, /v1/health
│   │   ├── users/            # /v1/users/*
│   │   ├── enquiries/        # /v1/enquiries/*
│   │   ├── submissions/      # /v1/submissions/*
│   │   ├── admin/            # /v1/admin/*, /v1/feature-flags/*
│   │   └── triggers/
│   │       ├── post_confirmation/   # Cognito trigger — creates DynamoDB user profile
│   │       ├── ses_bounce/          # SES bounce handler
│   │       └── custom_auth_challenge/  # Phone OTP custom auth
│   ├── layers/shared/        # Lambda layer — built by `make build-layer`
│   └── shared/               # Source of truth for shared code (copied into layer)
│       ├── auth.py           # @require_role, @require_auth, get_user_id(), get_role()
│       ├── constants.py      # All enums, GSI names, entity type strings
│       ├── dynamodb.py       # DynamoDB client, PK/SK helpers, pagination
│       ├── exceptions.py     # AppError, NotFoundError, ValidationError, etc.
│       ├── feature_flags.py  # get_flag() with 60-second in-memory cache
│       ├── middleware.py     # Powertools logger
│       ├── models.py         # Pydantic v2 models for all entities
│       ├── s3.py             # Presigned URL helpers, CDN URL builders
│       └── ses.py            # Email sending
├── frontend/
│   └── src/
│       ├── pages/            # One file per page/route
│       ├── components/       # Shared UI components
│       ├── layouts/          # AdminLayout, PublicLayout
│       ├── store/            # Zustand stores (authStore, featureFlagStore)
│       ├── lib/              # api.ts (Axios instance), utils.ts
│       └── types/            # TypeScript interfaces (index.ts)
├── infrastructure/
│   ├── main.tf               # All Lambda and infra modules
│   ├── frontend.tf           # Frontend build + S3 deploy + CloudFront invalidation
│   ├── locals.tf             # Naming conventions, Lambda source paths
│   ├── outputs.tf            # Outputs used by frontend and DEPLOY.md
│   ├── variables.tf          # All input variables
│   ├── providers.tf          # AWS provider (ap-south-1 + us-east-1 for WAF)
│   ├── modules/              # dynamodb, s3, cloudfront, cognito, api_gateway, iam, ses, lambda
│   └── environments/
│       ├── dev.tfvars
│       ├── staging.tfvars
│       └── prod.tfvars
├── CLAUDE.md                 # ← this file
├── DEPLOY.md                 # First-time setup guide
├── Makefile                  # Build and deploy targets
└── docs/
    ├── ARCHITECTURE.md       # System design, infra, auth flow
    ├── DATA_MODEL.md         # DynamoDB schema, GSI reference, access patterns
    ├── API.md                # Full REST API reference (47 endpoints)
    └── USER_GUIDE.md         # Functional guide — roles, workflows, features
```

---

## Backend — How to Write Lambda Code

Each Lambda has three files: `handler.py` (entry point), `router.py` (routes), `service.py` (business logic).

### Adding a new endpoint

1. Add the route in `router.py`:

```python
@app.get("/v1/things/<thing_id>")
@require_role(Role.ADMIN, Role.SUPER_ADMIN)
def get_thing(thing_id: str):
    return ok(_svc.get_thing(thing_id))
```

2. Add the business logic in `service.py`.

3. Use decorators from `shared/auth.py` for access control:
   - `@require_role(Role.ADMIN, Role.SUPER_ADMIN)` — specific roles
   - `@require_auth` — any authenticated user
   - No decorator — public endpoint

4. Use helpers from `shared/dynamodb.py`:
   - `ok(data)` — wraps a single item in the response envelope
   - `ok_list(items, last_key)` — wraps a list with pagination
   - `get_user_id()` — current user's Cognito sub
   - `get_role()` — current user's role

5. Raise typed exceptions from `shared/exceptions.py`:
   - `ValidationError("message")` → 400
   - `UnauthorizedError` → 401
   - `ForbiddenError` → 403
   - `NotFoundError("message")` → 404

### DynamoDB patterns

PK/SK helper functions are in `shared/dynamodb.py`:

```python
pk_property(property_id)   # "PROPERTY#{id}"
pk_user(user_id)           # "USER#{id}"
sk_metadata()              # "METADATA"
sk_submission(id)          # "SUBMISSION#{id}"
```

GSI attribute builders:
```python
gsi1(state_code, city_slug, property_id)   # populates GSI1PK, GSI1SK
gsi2(bank_slug, auction_date_str, id)      # GSI2PK, GSI2SK
gsi3(property_type, status, date, id)      # GSI3PK, GSI3SK
gsi4(status, auction_date_str, id)         # GSI4PK, GSI4SK
gsi8(status, created_at, id)               # GSI8PK, GSI8SK (submissions)
```

Always use `model_dump(mode="json")` (not plain `model_dump()`) when storing Pydantic models to DynamoDB — this serialises `datetime.date` to ISO strings. Plain `model_dump()` returns Python `date` objects which DynamoDB cannot serialise.

```python
# Correct
item = { **validated.model_dump(mode="json"), ... }

# Wrong — will crash on auction_date
item = { **validated.model_dump(), ... }
```

### Pydantic models

All models are in `shared/models.py`. Use them for request validation:

```python
from shared.models import PropertyCreate
validated = PropertyCreate(**body)  # raises ValidationError on invalid input
```

Key models: `PropertyBase`, `PropertyCreate`, `PropertyUpdate`, `UserProfile`, `EnquiryCreate`, `SubmissionCreate`, `AlertCreate`, `FeatureFlagUpdate`.

### Feature flags

```python
from shared.feature_flags import get_flag
from shared.constants import FeatureFlag

if not get_flag(FeatureFlag.BROKER_SUBMISSIONS):
    raise ValidationError("Broker submissions are currently disabled.")
```

Cached for 60 seconds per Lambda instance. Available flags: `broker_submissions_enabled`, `user_registration_open`, `google_login_enabled`, `alerts_enabled`, `map_view_enabled`.

---

## Frontend — How to Write React Code

### Tech stack

React 18, TypeScript, Vite, Tailwind CSS, React Query, React Router v6, AWS Amplify, Zod, React Hook Form.

### API calls

Use the shared Axios instance — never use `fetch` directly:

```typescript
import api from '@/lib/api'

// Query
const { data } = useQuery(['thing', id], () =>
  api.get<ApiResponse<Thing>>(`/things/${id}`).then(r => r.data.data)
)

// Mutation
const mutation = useMutation((body: CreateThingBody) =>
  api.post('/things', body).then(r => r.data)
)
```

The `api` instance automatically attaches the Cognito JWT on every request and redirects to `/auth/login` on 401.

### TypeScript types

All shared types are in `frontend/src/types/index.ts`. Add new types there. Key types: `Property`, `Submission`, `Enquiry`, `UserProfile`, `Alert`, `PropertyDocument`, `ApiResponse<T>`.

### Adding a new page

1. Create `frontend/src/pages/SomePage.tsx`
2. Add the route in `frontend/src/App.tsx`
3. Wrap with `<ProtectedRoute>` if auth is required, or `<ProtectedRoute requiredRole="ADMIN">` for role-gated pages

### Auth store

```typescript
import { useAuthStore } from '@/store/authStore'

const { user, isAuthenticated, signOut } = useAuthStore()
// user.role, user.email, user.name
```

To read auth state outside a React component (e.g. in an async callback):
```typescript
const role = useAuthStore.getState().user?.role
```

### Styling

Tailwind CSS only — no custom CSS files. Use `clsx` for conditional classes:

```typescript
import clsx from 'clsx'
className={clsx('base-class', isActive && 'active-class')}
```

Common utility classes are defined in `frontend/src/index.css`:
- `.btn-primary` — primary button
- `.input` — text input
- `.label` — form label
- `.card` — white card with shadow

---

## Infrastructure — Key Facts

- **Resource naming:** `auction-properties-{env}-{resource}` e.g. `auction-properties-dev-table`
- **Lambda runtime:** Python 3.12, arm64 architecture
- **DynamoDB table:** `auction-properties-{env}-table`, single table, 9 GSIs, on-demand billing
- **S3 buckets:** `auction-properties-{env}-frontend` (SPA), `auction-properties-{env}-media` (images/videos/docs)
- **CloudFront:** Two distributions — frontend CDN and media CDN. Both use OAC (direct S3 access blocked)
- **Cognito User Pool ID:** `ap-south-1_YLZCiB8VG` (dev)
- **API Gateway URL:** `https://j3oandh5ve.execute-api.ap-south-1.amazonaws.com/dev` (dev)
- **Frontend CDN:** `dxi0tkh81hr1h.cloudfront.net` (dev)
- **Media CDN:** `d303uwpncndzed.cloudfront.net` (dev)
- **SSM prefix:** `/auction-properties/{env}/` — all Lambda env config is also written here

To add a new Lambda environment variable, add it to the `shared_env` local in `infrastructure/main.tf` and it will be injected into all Lambdas automatically.

---

## User Roles

Roles are Cognito User Pool groups. Precedence (highest first):

| Role | Can do |
|---|---|
| `SUPER_ADMIN` | Everything + delete properties, change user roles, toggle feature flags |
| `ADMIN` | Manage properties, review submissions, handle enquiries, manage users |
| `BROKER` | Submit properties, manage own submissions |
| `INVESTOR` | Browse + portfolio view |
| `RETAIL_BUYER` | Browse, save, enquire, create alerts (default on signup) |

---

## DynamoDB — Quick Reference

| Entity | PK | SK |
|---|---|---|
| Property | `PROPERTY#{id}` | `METADATA` |
| User Profile | `USER#{id}` | `PROFILE` |
| Enquiry | `USER#{user_id}` | `ENQUIRY#{id}` |
| Saved Property | `USER#{user_id}` | `SAVED#{property_id}` |
| Broker Submission | `USER#{broker_id}` | `SUBMISSION#{id}` |
| Search Alert | `USER#{user_id}` | `ALERT#{id}` |
| Feature Flag | `CONFIG#FEATURE_FLAGS` | `FLAG#{flag_name}` |
| Audit Log | `AUDIT#{type}#{entity_id}` | `LOG#{created_at}#{log_id}` |

Full schema in `docs/DATA_MODEL.md`.

---

## Common Gotchas

- **`model_dump(mode="json")` is required** when writing Pydantic models to DynamoDB — `auction_date` is a Python `date` object and DynamoDB cannot serialise it.
- **Never hardcode table names or bucket names** — always read from `shared/constants.py` (`TABLE_NAME`, `MEDIA_BUCKET`, etc.) which reads from Lambda env vars.
- **Lambda layer must be rebuilt** before `tf-apply` picks up shared code changes — `make build-layer` runs automatically as part of `make tf-apply`.
- **Frontend `.env.production`** is auto-generated by Terraform from live outputs — never edit it manually, changes will be overwritten on next deploy.
- **`useAuthStore.getState()`** (not the hook) must be used inside async callbacks or outside React components to read auth state after `initAuth()` resolves.
- **Submissions media** (`images`, `videos`, `documents`) is stored at the top level of the submission DynamoDB item, NOT inside `raw_property_data`. On approval, it is copied to the new Property record.
