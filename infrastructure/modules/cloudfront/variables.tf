variable "prefix" { type = string }
variable "frontend_bucket_id" { type = string }
variable "frontend_bucket_regional_domain" { type = string }
variable "media_bucket_id" { type = string }
variable "media_bucket_regional_domain" { type = string }
variable "domain_name" { type = string }
variable "enable_waf" {
  type    = bool
  default = true
}

variable "frontend_acm_certificate_arn" {
  description = "ACM certificate ARN (us-east-1) for the frontend distribution. Empty = use default *.cloudfront.net cert."
  type        = string
  default     = ""
}

variable "media_acm_certificate_arn" {
  description = "ACM certificate ARN (us-east-1) for the media distribution. Empty = use default *.cloudfront.net cert."
  type        = string
  default     = ""
}

variable "frontend_aliases" {
  description = "Custom domain aliases for the frontend distribution (e.g. apex + www)."
  type        = list(string)
  default     = []
}

variable "media_aliases" {
  description = "Custom domain aliases for the media distribution (e.g. cdn subdomain)."
  type        = list(string)
  default     = []
}
