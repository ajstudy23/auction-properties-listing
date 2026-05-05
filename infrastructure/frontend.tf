# ─────────────────────────────────────────────────────────────────────────────
# Frontend: build React SPA, upload to S3, and invalidate CloudFront.
#
# Runs automatically during `terraform apply` whenever:
#   - Any file under frontend/src/** changes (content hash)
#   - Any infrastructure output the app depends on changes
#     (API URL, Cognito IDs, CloudFront domain, etc.)
#
# The .env.production file is generated from live Terraform outputs so the
# build always uses the correct endpoints — no manual .env file management.
# ─────────────────────────────────────────────────────────────────────────────

locals {
  # Hash every file under frontend/src so any source change triggers a redeploy
  frontend_src_hash = sha256(join("", [
    for f in sort(fileset("${path.module}/../frontend/src", "**/*")) :
    filesha256("${path.module}/../frontend/src/${f}")
  ]))

  # package.json / vite.config changes also matter
  frontend_config_hash = sha256(join("", [
    filesha256("${path.module}/../frontend/package.json"),
    filesha256("${path.module}/../frontend/vite.config.ts"),
  ]))
}

locals {
  # Public URLs the SPA is served from. When a custom domain is configured we
  # use it (so OAuth redirect URIs match what's whitelisted in Cognito);
  # otherwise fall back to the CloudFront-assigned hostnames.
  frontend_public_url = local.use_custom_domain ? "https://www.${var.domain_name}" : "https://${module.cloudfront.frontend_distribution_domain}"
  media_public_url    = local.use_custom_domain ? "https://cdn.${var.domain_name}" : "https://${module.cloudfront.media_distribution_domain}"
}

resource "null_resource" "frontend_deploy" {
  triggers = {
    # Rebuild when source or config files change
    src_hash    = local.frontend_src_hash
    config_hash = local.frontend_config_hash

    # Rebuild when any infrastructure value the frontend uses changes
    api_url         = "${module.api_gateway.invoke_url}/v1"
    user_pool_id    = module.cognito.user_pool_id
    app_client_id   = module.cognito.user_pool_client_id
    cognito_domain  = module.cognito.hosted_ui_domain
    media_cdn       = local.media_public_url
    frontend_url    = local.frontend_public_url
    distribution_id = module.cloudfront.frontend_distribution_id
    bucket          = module.s3.frontend_bucket_name
  }

  provisioner "local-exec" {
    working_dir = "${path.module}/../frontend"
    interpreter = ["/bin/bash", "-c"]
    command     = <<-EOT
      set -e

      echo ">>> Writing .env.production..."
      printf '%s\n' \
        'VITE_API_BASE_URL=${module.api_gateway.invoke_url}/v1' \
        'VITE_COGNITO_USER_POOL_ID=${module.cognito.user_pool_id}' \
        'VITE_COGNITO_CLIENT_ID=${module.cognito.user_pool_client_id}' \
        'VITE_COGNITO_DOMAIN=${module.cognito.hosted_ui_domain}' \
        'VITE_MEDIA_CDN=${local.media_public_url}' \
        'VITE_COGNITO_REDIRECT_SIGN_IN=${local.frontend_public_url}/auth/callback' \
        'VITE_COGNITO_REDIRECT_SIGN_OUT=${local.frontend_public_url}/' \
        'VITE_ENV=${var.env}' \
        > .env.production

      echo ">>> Building frontend..."
      npm run build

      echo ">>> Syncing to S3..."
      aws s3 sync dist/ 's3://${module.s3.frontend_bucket_name}/' --delete

      echo ">>> Invalidating CloudFront cache..."
      aws cloudfront create-invalidation \
        --distribution-id '${module.cloudfront.frontend_distribution_id}' \
        --paths '/*'

      echo ">>> Frontend deployed."
    EOT
  }

  depends_on = [
    module.cloudfront,
    module.s3,
    module.api_gateway,
    module.cognito,
  ]
}
