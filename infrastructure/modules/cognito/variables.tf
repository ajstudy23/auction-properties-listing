variable "prefix" { type = string }
variable "domain_name" { type = string }
variable "ses_from_email" { type = string }
variable "ses_source_arn" { type = string }
variable "google_oauth_client_id" {
  type      = string
  sensitive = true
}
variable "google_oauth_client_secret" {
  type      = string
  sensitive = true
}
variable "post_confirmation_lambda_arn" { type = string }
variable "custom_auth_lambda_arn" { type = string }
variable "cognito_sms_role_arn" {
  type    = string
  default = ""
}
variable "env" { type = string }
variable "use_ses_for_email" {
  description = "Send Cognito verification emails via SES. When false, use Cognito's default sender (50/day limit, generic From address). Keep false until SES production access is granted."
  type        = bool
  default     = false
}
variable "tags" {
  type    = map(string)
  default = {}
}
