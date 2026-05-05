output "api_gateway_url" {
  description = "Base URL for the REST API"
  value       = module.api_gateway.invoke_url
}

output "frontend_distribution_domain" {
  description = "CloudFront domain for the React SPA"
  value       = module.cloudfront.frontend_distribution_domain
}

output "media_distribution_domain" {
  description = "CloudFront domain for property images"
  value       = module.cloudfront.media_distribution_domain
}

output "frontend_distribution_id" {
  description = "CloudFront distribution ID (needed for cache invalidation on deploy)"
  value       = module.cloudfront.frontend_distribution_id
}

output "frontend_bucket_name" {
  description = "S3 bucket name for the React SPA static files"
  value       = module.s3.frontend_bucket_name
}

output "media_bucket_name" {
  description = "S3 bucket name for property images and PDFs"
  value       = module.s3.media_bucket_name
}

output "cognito_user_pool_id" {
  description = "Cognito User Pool ID"
  value       = module.cognito.user_pool_id
}

output "cognito_user_pool_client_id" {
  description = "Cognito App Client ID (used in the React app)"
  value       = module.cognito.user_pool_client_id
}

output "cognito_hosted_ui_domain" {
  description = "Cognito hosted UI domain for OAuth flows"
  value       = module.cognito.hosted_ui_domain
}

output "dynamodb_table_name" {
  description = "DynamoDB single table name"
  value       = module.dynamodb.table_name
}

output "ses_domain_verification_token" {
  description = "SES domain verification TXT record value — add to DNS"
  value       = module.ses.domain_verification_token
}

output "ses_dkim_tokens" {
  description = "SES DKIM CNAME record values — add to DNS (3 records)"
  value       = module.ses.dkim_tokens
}

output "frontend_url" {
  description = "Public URL for the React SPA (custom domain if configured, otherwise *.cloudfront.net)"
  value       = local.use_custom_domain ? "https://www.${var.domain_name}" : "https://${module.cloudfront.frontend_distribution_domain}"
}

output "media_url" {
  description = "Public URL for the media CDN (custom domain if configured, otherwise *.cloudfront.net)"
  value       = local.use_custom_domain ? "https://cdn.${var.domain_name}" : "https://${module.cloudfront.media_distribution_domain}"
}
