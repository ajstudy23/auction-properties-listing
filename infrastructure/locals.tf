locals {
  prefix = "${var.project_name}-${var.env}"

  common_tags = {
    Project     = var.project_name
    Environment = var.env
    ManagedBy   = "terraform"
    Region      = var.aws_region
  }

  # SSM parameter path prefix — all Lambda config reads from here
  ssm_prefix = "/${var.project_name}/${var.env}"

  # Lambda source directories (relative to infrastructure/ for archive_file)
  lambda_src = {
    properties          = "../backend/lambdas/properties"
    users               = "../backend/lambdas/users"
    enquiries           = "../backend/lambdas/enquiries"
    submissions         = "../backend/lambdas/submissions"
    admin               = "../backend/lambdas/admin"
    post_confirmation   = "../backend/lambdas/triggers/post_confirmation"
    ses_bounce          = "../backend/lambdas/triggers/ses_bounce"
    custom_auth         = "../backend/lambdas/triggers/custom_auth_challenge"
  }

  # Layer source (built by `make build-layer`)
  # The zip must contain python/ at root — Lambda looks for /opt/python/
  layer_src = "../backend/layers/shared"
}
