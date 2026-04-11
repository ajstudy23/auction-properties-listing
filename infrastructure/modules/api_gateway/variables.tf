variable "prefix"               { type = string }
variable "env"                  { type = string }
variable "cognito_user_pool_arn" { type = string }
variable "domain_name"          { type = string }
variable "log_retention" {
  type    = number
  default = 30
}

variable "lambda_integrations" {
  description = "Map of route key → Lambda invoke ARN"
  type = object({
    properties  = string
    users       = string
    enquiries   = string
    submissions = string
    admin       = string
  })
}
