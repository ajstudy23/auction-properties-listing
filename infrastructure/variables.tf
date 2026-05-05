variable "env" {
  description = "Environment name: dev | staging | prod"
  type        = string
  validation {
    condition     = contains(["dev", "staging", "prod"], var.env)
    error_message = "env must be dev, staging, or prod."
  }
}

variable "aws_region" {
  description = "Primary AWS region (default: Mumbai)"
  type        = string
  default     = "ap-south-1"
}

variable "project_name" {
  description = "Project name prefix used in all resource names"
  type        = string
  default     = "auction-properties"
}

variable "domain_name" {
  description = "Root domain name (e.g. auctionproperties.in). Used for Cognito hosted UI, SES, and CloudFront aliases."
  type        = string
}

variable "google_oauth_client_id" {
  description = "Google OAuth 2.0 client ID for Cognito social login. Leave empty to skip Google login."
  type        = string
  sensitive   = true
  default     = ""
}

variable "google_oauth_client_secret" {
  description = "Google OAuth 2.0 client secret for Cognito social login. Leave empty to skip Google login."
  type        = string
  sensitive   = true
  default     = ""
}

variable "ses_from_email" {
  description = "SES verified sender email address (e.g. noreply@auctionproperties.in)"
  type        = string
}

variable "alert_email" {
  description = "Admin alert email — receives enquiry notifications and operational alerts"
  type        = string
}

variable "lambda_runtime" {
  description = "Python runtime version for all Lambda functions"
  type        = string
  default     = "python3.12"
}

variable "lambda_log_retention_days" {
  description = "CloudWatch log retention for Lambda functions (days)"
  type        = number
  default     = 30
}

variable "enable_waf" {
  description = "Attach WAFv2 WebACL to CloudFront (set false for dev to save cost)"
  type        = bool
  default     = true
}

variable "route53_zone_id" {
  description = "Route 53 public hosted zone ID for var.domain_name. Empty = skip ACM/aliases (use *.cloudfront.net default URL)."
  type        = string
  default     = ""
}

variable "cognito_email_via_ses" {
  description = "Send Cognito verification/password-reset emails via SES (custom From address). Requires SES production access. When false, Cognito's default sender is used (50/day limit, generic From)."
  type        = bool
  default     = false
}
