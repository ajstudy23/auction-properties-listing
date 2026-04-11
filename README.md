# AuctionProperties.in

A platform for discovering and tracking bank auction properties across India. Lenders list foreclosed assets for public auction under SARFAESI and DRT proceedings. The platform connects buyers with verified auction opportunities through a structured broker submission and admin review workflow.

## Documentation

| Document | Description |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System architecture, infrastructure, and component design |
| [docs/DATA_MODEL.md](docs/DATA_MODEL.md) | DynamoDB schema, entity patterns, and GSI reference |
| [docs/API.md](docs/API.md) | Complete REST API reference |
| [docs/USER_GUIDE.md](docs/USER_GUIDE.md) | Functional guide — roles, workflows, and features |
| [DEPLOY.md](DEPLOY.md) | First-time deployment and infrastructure setup |

## Quick Start

### Prerequisites

| Tool | Version |
|---|---|
| AWS CLI | v2+ |
| Terraform | ≥ 1.7 |
| Python | 3.12 |
| Node.js | ≥ 20 |

### Deploy (all environments)

```bash
# Configure AWS credentials
aws configure --profile satcdc

# First time: bootstrap Terraform state backend (see DEPLOY.md)
make tf-init ENV=dev

# Deploy everything — infra, lambdas, and frontend — in one command
AWS_PROFILE=satcdc make tf-apply ENV=dev
```

`make tf-apply` handles the full stack: Lambda layer build → Lambda deploys → frontend build → S3 upload → CloudFront invalidation.

### Local development

```bash
# Frontend dev server
cd frontend && npm install && npm run dev

# Run backend tests
cd backend && pytest tests/ -v
```

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, React Query |
| Backend | Python 3.12 on AWS Lambda (arm64) |
| API | AWS API Gateway (REST) + Cognito authorizer |
| Database | DynamoDB (single-table, 9 GSIs) |
| Auth | AWS Cognito — email/password, phone OTP, Google OAuth |
| Storage | S3 + CloudFront (media CDN) |
| Email | Amazon SES |
| IaC | Terraform |
| Region | ap-south-1 (Mumbai) |
