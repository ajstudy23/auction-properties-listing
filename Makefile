.PHONY: help build-layer build-lambdas build tf-init tf-plan tf-apply tf-destroy lint test

PYTHON     := python3
PIP        := pip3
ENV        ?= dev
TF_DIR     := infrastructure
LAYER_DIR  := backend/layers/shared
SHARED_DIR := backend/shared

help:
	@echo "Usage: make <target> [ENV=dev|staging|prod]"
	@echo ""
	@echo "Deploy (one command does everything):"
	@echo "  AWS_PROFILE=satcdc make tf-apply ENV=dev"
	@echo "  Builds Lambda layer, applies Terraform (infra + lambdas),"
	@echo "  then builds + uploads frontend to S3 + invalidates CloudFront."
	@echo ""
	@echo "Terraform targets:"
	@echo "  tf-init         terraform init for ENV"
	@echo "  tf-plan         plan (includes frontend src hash in triggers)"
	@echo "  tf-apply        apply everything — infra, lambdas, and frontend"
	@echo "  tf-destroy      terraform destroy for ENV (dangerous!)"
	@echo ""
	@echo "Standalone targets (use when skipping Terraform):"
	@echo "  build-layer     Install Python deps and copy shared/ into layer"
	@echo "  build-lambdas   Zip each Lambda function directory"
	@echo "  frontend-deploy Build + S3 sync + CloudFront invalidation only"
	@echo ""
	@echo "Dev targets:"
	@echo "  lint            Run ruff on all Python code"
	@echo "  test            Run pytest"
	@echo "  frontend-dev    Start Vite dev server"

# ── Lambda Layer ──────────────────────────────────────────────────────────────

build-layer:
	@echo ">>> Installing Lambda layer dependencies (linux/arm64 wheels)..."
	rm -rf $(LAYER_DIR)/python
	mkdir -p $(LAYER_DIR)/python
	$(PIP) install -r $(LAYER_DIR)/requirements.txt \
		-t $(LAYER_DIR)/python \
		--quiet \
		--platform manylinux2014_aarch64 \
		--implementation cp \
		--python-version 3.12 \
		--only-binary :all:
	@echo ">>> Copying shared package into layer..."
	cp -r $(SHARED_DIR) $(LAYER_DIR)/python/shared
	@echo ">>> Layer ready at $(LAYER_DIR)/python/"

# ── Lambda zips (Terraform uses archive_file, but manual zips for CI) ─────────

build-lambdas: build-layer
	@echo ">>> Zipping Lambda functions..."
	@for dir in backend/lambdas/properties backend/lambdas/users backend/lambdas/enquiries \
	             backend/lambdas/submissions backend/lambdas/admin \
	             backend/lambdas/triggers/post_confirmation \
	             backend/lambdas/triggers/ses_bounce \
	             backend/lambdas/triggers/custom_auth_challenge; do \
		name=$$(basename $$dir); \
		echo "  Zipping $$name..."; \
		cd $$dir && zip -r ../../../build/$${name}.zip . -x "*.pyc" -x "__pycache__/*" > /dev/null && cd -; \
	done
	@echo ">>> Lambda zips ready in backend/build/"

build: build-layer build-lambdas

# ── Terraform ─────────────────────────────────────────────────────────────────

tf-init:
	cd $(TF_DIR) && terraform init -reconfigure \
		-backend-config="key=$(ENV)/terraform.tfstate"

tf-plan: build-layer
	cd $(TF_DIR) && terraform plan \
		-var-file="environments/$(ENV).tfvars" \
		-out=$(ENV).tfplan

tf-apply: build-layer
	cd $(TF_DIR) && terraform apply \
		-var-file="environments/$(ENV).tfvars" \
		-auto-approve

tf-destroy:
	@echo "WARNING: This will destroy all $(ENV) infrastructure!"
	@read -p "Type 'yes' to confirm: " confirm && [ "$$confirm" = "yes" ]
	cd $(TF_DIR) && terraform destroy \
		-var-file="environments/$(ENV).tfvars" \
		-auto-approve

# ── Quality ───────────────────────────────────────────────────────────────────

lint:
	$(PIP) install ruff --quiet
	ruff check backend/

test:
	$(PIP) install pytest pytest-mock moto boto3 --quiet
	cd backend && python -m pytest tests/ -v

# ── Frontend ──────────────────────────────────────────────────────────────────

frontend-dev:
	cd frontend && npm run dev

frontend-build:
	cd frontend && npm run build

frontend-deploy: frontend-build
	@echo ">>> Syncing frontend build to S3..."
	aws s3 sync frontend/dist/ s3://auction-properties-$(ENV)-frontend/ --delete
	@echo ">>> Invalidating CloudFront cache..."
	aws cloudfront create-invalidation \
		--distribution-id $$(AWS_PROFILE=$(AWS_PROFILE) terraform -chdir=$(TF_DIR) output -raw frontend_distribution_id) \
		--paths "/*"
