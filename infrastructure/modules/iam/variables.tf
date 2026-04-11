variable "prefix" { type = string }
variable "dynamodb_table_arn" { type = string }
variable "media_bucket_arn" { type = string }
variable "ssm_prefix" { type = string }
variable "ses_arn" { type = string }
variable "cognito_sms_external_id" {
  type    = string
  default = "auction-properties-cognito-sms"
}
