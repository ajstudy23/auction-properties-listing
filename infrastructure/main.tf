# ── DynamoDB ──────────────────────────────────────────────────────────────────

module "dynamodb" {
  source     = "./modules/dynamodb"
  table_name = "${local.prefix}-table"
}

# ── S3 ────────────────────────────────────────────────────────────────────────

module "s3" {
  source = "./modules/s3"
  prefix = local.prefix
}

# ── SES ───────────────────────────────────────────────────────────────────────

module "ses" {
  source      = "./modules/ses"
  prefix      = local.prefix
  domain_name = var.domain_name
  alert_email = var.alert_email
}

# ── IAM ───────────────────────────────────────────────────────────────────────

module "iam" {
  source                  = "./modules/iam"
  prefix                  = local.prefix
  dynamodb_table_arn      = module.dynamodb.table_arn
  media_bucket_arn        = module.s3.media_bucket_arn
  ssm_prefix              = local.ssm_prefix
  ses_arn                 = module.ses.domain_identity_arn
  cognito_sms_external_id = "${local.prefix}-cognito-sms"
}

# ── Lambda Layer ──────────────────────────────────────────────────────────────

data "archive_file" "shared_layer" {
  type        = "zip"
  source_dir  = local.layer_src
  output_path = "${path.module}/../backend/build/shared_layer.zip"
  excludes    = ["requirements.txt", "__pycache__", "*.pyc"]
}

resource "aws_lambda_layer_version" "shared" {
  layer_name               = "${local.prefix}-shared"
  filename                 = data.archive_file.shared_layer.output_path
  source_code_hash         = data.archive_file.shared_layer.output_base64sha256
  compatible_runtimes      = [var.lambda_runtime]
  compatible_architectures = ["arm64"]

  lifecycle {
    create_before_destroy = true
  }
}

# ── Lambda Functions ──────────────────────────────────────────────────────────

locals {
  shared_env = {
    DYNAMODB_TABLE               = module.dynamodb.table_name
    MEDIA_BUCKET                 = module.s3.media_bucket_name
    MEDIA_CDN_DOMAIN             = local.use_custom_domain ? "cdn.${var.domain_name}" : module.cloudfront.media_distribution_domain
    SES_FROM_EMAIL               = var.ses_from_email
    ALERT_EMAIL                  = var.alert_email
    ENV                          = var.env
    LOG_LEVEL                    = var.env == "prod" ? "WARNING" : "DEBUG"
    POWERTOOLS_SERVICE_NAME      = var.project_name
    POWERTOOLS_METRICS_NAMESPACE = var.project_name
    CORS_ORIGIN                  = local.use_custom_domain ? "https://www.${var.domain_name}" : "https://${module.cloudfront.frontend_distribution_domain}"
  }
}

module "lambda_properties" {
  source        = "./modules/lambda"
  function_name = "${local.prefix}-properties"
  handler       = "handler.handler"
  source_dir    = local.lambda_src.properties
  role_arn      = module.iam.lambda_properties_role_arn
  layers        = [aws_lambda_layer_version.shared.arn]
  memory_size   = 512
  timeout       = 30
  environment   = local.shared_env
  runtime       = var.lambda_runtime
  log_retention = var.lambda_log_retention_days
}

module "lambda_users" {
  source        = "./modules/lambda"
  function_name = "${local.prefix}-users"
  handler       = "handler.handler"
  source_dir    = local.lambda_src.users
  role_arn      = module.iam.lambda_users_role_arn
  layers        = [aws_lambda_layer_version.shared.arn]
  memory_size   = 256
  timeout       = 15
  environment   = local.shared_env
  runtime       = var.lambda_runtime
  log_retention = var.lambda_log_retention_days
}

module "lambda_enquiries" {
  source        = "./modules/lambda"
  function_name = "${local.prefix}-enquiries"
  handler       = "handler.handler"
  source_dir    = local.lambda_src.enquiries
  role_arn      = module.iam.lambda_enquiries_role_arn
  layers        = [aws_lambda_layer_version.shared.arn]
  memory_size   = 256
  timeout       = 15
  environment   = local.shared_env
  runtime       = var.lambda_runtime
  log_retention = var.lambda_log_retention_days
}

module "lambda_submissions" {
  source        = "./modules/lambda"
  function_name = "${local.prefix}-submissions"
  handler       = "handler.handler"
  source_dir    = local.lambda_src.submissions
  role_arn      = module.iam.lambda_submissions_role_arn
  layers        = [aws_lambda_layer_version.shared.arn]
  memory_size   = 256
  timeout       = 15
  environment   = local.shared_env
  runtime       = var.lambda_runtime
  log_retention = var.lambda_log_retention_days
}

module "lambda_admin" {
  source        = "./modules/lambda"
  function_name = "${local.prefix}-admin"
  handler       = "handler.handler"
  source_dir    = local.lambda_src.admin
  role_arn      = module.iam.lambda_admin_role_arn
  layers        = [aws_lambda_layer_version.shared.arn]
  memory_size   = 256
  timeout       = 20
  environment = merge(local.shared_env, {
    COGNITO_USER_POOL_ID = module.cognito.user_pool_id
  })
  runtime       = var.lambda_runtime
  log_retention = var.lambda_log_retention_days
}

module "lambda_post_confirmation" {
  source        = "./modules/lambda"
  function_name = "${local.prefix}-post-confirmation"
  handler       = "handler.handler"
  source_dir    = local.lambda_src.post_confirmation
  role_arn      = module.iam.lambda_post_confirmation_role_arn
  layers        = [aws_lambda_layer_version.shared.arn]
  memory_size   = 128
  timeout       = 10
  environment = {
    DYNAMODB_TABLE          = module.dynamodb.table_name
    ENV                     = var.env
    LOG_LEVEL               = "INFO"
    POWERTOOLS_SERVICE_NAME = "${var.project_name}-post-confirmation"
  }
  runtime       = var.lambda_runtime
  log_retention = var.lambda_log_retention_days
}

module "lambda_ses_bounce" {
  source        = "./modules/lambda"
  function_name = "${local.prefix}-ses-bounce"
  handler       = "handler.handler"
  source_dir    = local.lambda_src.ses_bounce
  role_arn      = module.iam.lambda_ses_bounce_role_arn
  layers        = [aws_lambda_layer_version.shared.arn]
  memory_size   = 128
  timeout       = 10
  environment = {
    DYNAMODB_TABLE          = module.dynamodb.table_name
    ENV                     = var.env
    LOG_LEVEL               = "INFO"
    POWERTOOLS_SERVICE_NAME = "${var.project_name}-ses-bounce"
  }
  runtime       = var.lambda_runtime
  log_retention = var.lambda_log_retention_days
}

module "lambda_custom_auth" {
  source        = "./modules/lambda"
  function_name = "${local.prefix}-custom-auth"
  handler       = "handler.handler"
  source_dir    = local.lambda_src.custom_auth
  role_arn      = module.iam.lambda_post_confirmation_role_arn
  layers        = [aws_lambda_layer_version.shared.arn]
  memory_size   = 128
  timeout       = 5
  environment = {
    ENV                     = var.env
    LOG_LEVEL               = "INFO"
    POWERTOOLS_SERVICE_NAME = "${var.project_name}-custom-auth"
  }
  runtime       = var.lambda_runtime
  log_retention = var.lambda_log_retention_days
}

# ── Cognito ───────────────────────────────────────────────────────────────────

module "cognito" {
  source = "./modules/cognito"

  prefix                       = local.prefix
  domain_name                  = var.domain_name
  ses_from_email               = var.ses_from_email
  ses_source_arn               = module.ses.domain_identity_arn
  google_oauth_client_id       = var.google_oauth_client_id
  google_oauth_client_secret   = var.google_oauth_client_secret
  post_confirmation_lambda_arn = module.lambda_post_confirmation.function_arn
  custom_auth_lambda_arn       = module.lambda_custom_auth.function_arn
  cognito_sms_role_arn         = module.iam.cognito_sms_role_arn
  env                          = var.env
  use_ses_for_email            = var.cognito_email_via_ses
}

# Allow Cognito to invoke trigger Lambdas
resource "aws_lambda_permission" "cognito_post_confirmation" {
  statement_id  = "AllowCognitoPostConfirmation"
  action        = "lambda:InvokeFunction"
  function_name = module.lambda_post_confirmation.function_name
  principal     = "cognito-idp.amazonaws.com"
  source_arn    = module.cognito.user_pool_arn
}

resource "aws_lambda_permission" "cognito_custom_auth_define" {
  statement_id  = "AllowCognitoCustomAuthDefine"
  action        = "lambda:InvokeFunction"
  function_name = module.lambda_custom_auth.function_name
  principal     = "cognito-idp.amazonaws.com"
  source_arn    = module.cognito.user_pool_arn
}

# ── CloudFront ────────────────────────────────────────────────────────────────

module "cloudfront" {
  source = "./modules/cloudfront"

  prefix                          = local.prefix
  frontend_bucket_id              = module.s3.frontend_bucket_id
  frontend_bucket_regional_domain = module.s3.frontend_bucket_regional_domain
  media_bucket_id                 = module.s3.media_bucket_id
  media_bucket_regional_domain    = module.s3.media_bucket_regional_domain
  domain_name                     = var.domain_name
  enable_waf                      = var.enable_waf

  frontend_aliases             = local.frontend_aliases
  media_aliases                = local.media_aliases
  frontend_acm_certificate_arn = local.use_custom_domain ? aws_acm_certificate_validation.frontend[0].certificate_arn : ""
  media_acm_certificate_arn    = local.use_custom_domain ? aws_acm_certificate_validation.media[0].certificate_arn : ""

  providers = {
    aws.us_east_1 = aws.us_east_1
  }
}

# ── API Gateway ───────────────────────────────────────────────────────────────

module "api_gateway" {
  source = "./modules/api_gateway"

  prefix                = local.prefix
  env                   = var.env
  cognito_user_pool_arn = module.cognito.user_pool_arn
  domain_name           = var.domain_name
  log_retention         = var.lambda_log_retention_days

  lambda_integrations = {
    properties  = module.lambda_properties.invoke_arn
    users       = module.lambda_users.invoke_arn
    enquiries   = module.lambda_enquiries.invoke_arn
    submissions = module.lambda_submissions.invoke_arn
    admin       = module.lambda_admin.invoke_arn
  }
}

# Allow API Gateway to invoke each Lambda
locals {
  api_lambda_permissions = {
    properties  = module.lambda_properties.function_name
    users       = module.lambda_users.function_name
    enquiries   = module.lambda_enquiries.function_name
    submissions = module.lambda_submissions.function_name
    admin       = module.lambda_admin.function_name
  }
}

resource "aws_lambda_permission" "apigw" {
  for_each = local.api_lambda_permissions

  statement_id  = "AllowAPIGateway-${each.key}"
  action        = "lambda:InvokeFunction"
  function_name = each.value
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${module.api_gateway.execution_arn}/*/*"
}

# ── SSM Parameters ─────────────────────────────────────────────────────────────

resource "aws_ssm_parameter" "config" {
  for_each = {
    "cognito/user-pool-id"       = module.cognito.user_pool_id
    "cognito/app-client-id"      = module.cognito.user_pool_client_id
    "dynamodb/table-name"        = module.dynamodb.table_name
    "s3/media-bucket-name"       = module.s3.media_bucket_name
    "s3/frontend-bucket-name"    = module.s3.frontend_bucket_name
    "cloudfront/media-domain"    = module.cloudfront.media_distribution_domain
    "cloudfront/frontend-domain" = module.cloudfront.frontend_distribution_domain
    "ses/from-address"           = var.ses_from_email
    "ses/alert-address"          = var.alert_email
    "api/gateway-url"            = module.api_gateway.invoke_url
  }

  name  = "${local.ssm_prefix}/${each.key}"
  type  = "String"
  value = each.value

  overwrite = true
}

resource "aws_ssm_parameter" "google_client_id" {
  count     = var.google_oauth_client_id != "" ? 1 : 0
  name      = "${local.ssm_prefix}/cognito/google-client-id"
  type      = "SecureString"
  value     = var.google_oauth_client_id
  overwrite = true
}

resource "aws_ssm_parameter" "google_client_secret" {
  count     = var.google_oauth_client_secret != "" ? 1 : 0
  name      = "${local.ssm_prefix}/cognito/google-client-secret"
  type      = "SecureString"
  value     = var.google_oauth_client_secret
  overwrite = true
}
