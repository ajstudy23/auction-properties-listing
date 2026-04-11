variable "prefix"                          { type = string }
variable "frontend_bucket_id"             { type = string }
variable "frontend_bucket_regional_domain" { type = string }
variable "media_bucket_id"                { type = string }
variable "media_bucket_regional_domain"   { type = string }
variable "domain_name"                    { type = string }
variable "enable_waf" {
  type    = bool
  default = true
}
