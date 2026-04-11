# ── CloudWatch Logs role for API Gateway (account-level setting) ──────────────

data "aws_iam_policy_document" "apigw_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["apigateway.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "apigw_cloudwatch" {
  name               = "${var.prefix}-apigw-cloudwatch"
  assume_role_policy = data.aws_iam_policy_document.apigw_assume.json
}

resource "aws_iam_role_policy_attachment" "apigw_cloudwatch" {
  role       = aws_iam_role.apigw_cloudwatch.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonAPIGatewayPushToCloudWatchLogs"
}

resource "aws_api_gateway_account" "main" {
  cloudwatch_role_arn = aws_iam_role.apigw_cloudwatch.arn
  depends_on          = [aws_iam_role_policy_attachment.apigw_cloudwatch]
}

# ── REST API ──────────────────────────────────────────────────────────────────

resource "aws_api_gateway_rest_api" "main" {
  name        = "${var.prefix}-api"
  description = "Auction Properties REST API"

  endpoint_configuration {
    types = ["REGIONAL"]
  }
}

# ── Cognito Authorizer ─────────────────────────────────────────────────────────

resource "aws_api_gateway_authorizer" "cognito" {
  name                   = "cognito"
  rest_api_id            = aws_api_gateway_rest_api.main.id
  type                   = "COGNITO_USER_POOLS"
  provider_arns          = [var.cognito_user_pool_arn]
  identity_source        = "method.request.header.Authorization"
  authorizer_result_ttl_in_seconds = 300
}

# ── /v1 base resource ─────────────────────────────────────────────────────────

resource "aws_api_gateway_resource" "v1" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_rest_api.main.root_resource_id
  path_part   = "v1"
}

# ── Route config: path prefix → Lambda integration ────────────────────────────

locals {
  # auth = NONE: Lambda handles all auth internally (role checks via require_role())
  # auth = COGNITO_USER_POOLS: Gateway pre-validates JWT (admin has no public endpoints)
  routes = {
    properties   = { path = "properties",   invoke_arn = var.lambda_integrations.properties,  auth = "NONE" }
    users        = { path = "users",        invoke_arn = var.lambda_integrations.users,        auth = "NONE" }
    enquiries    = { path = "enquiries",    invoke_arn = var.lambda_integrations.enquiries,    auth = "NONE" }
    submissions  = { path = "submissions",  invoke_arn = var.lambda_integrations.submissions,  auth = "NONE" }
    admin        = { path = "admin",        invoke_arn = var.lambda_integrations.admin,        auth = "COGNITO_USER_POOLS" }
    meta         = { path = "meta",         invoke_arn = var.lambda_integrations.properties,   auth = "NONE" }
    health       = { path = "health",       invoke_arn = var.lambda_integrations.properties,   auth = "NONE" }
    featureflags = { path = "feature-flags", invoke_arn = var.lambda_integrations.admin,       auth = "NONE" }
  }
}

# ── Resource + proxy for each route ──────────────────────────────────────────

resource "aws_api_gateway_resource" "route" {
  for_each    = local.routes
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_resource.v1.id
  path_part   = each.value.path
}

resource "aws_api_gateway_resource" "proxy" {
  for_each    = local.routes
  rest_api_id = aws_api_gateway_rest_api.main.id
  parent_id   = aws_api_gateway_resource.route[each.key].id
  path_part   = "{proxy+}"
}

# ANY method on {proxy+}
resource "aws_api_gateway_method" "proxy" {
  for_each    = local.routes
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.proxy[each.key].id
  http_method = "ANY"

  authorization = each.value.auth == "NONE" ? "NONE" : "COGNITO_USER_POOLS"
  authorizer_id = each.value.auth == "NONE" ? null : aws_api_gateway_authorizer.cognito.id
}

# Also handle requests without trailing path (e.g. GET /v1/properties)
resource "aws_api_gateway_method" "root" {
  for_each    = local.routes
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.route[each.key].id
  http_method = "ANY"

  authorization = each.value.auth == "NONE" ? "NONE" : "COGNITO_USER_POOLS"
  authorizer_id = each.value.auth == "NONE" ? null : aws_api_gateway_authorizer.cognito.id
}

# Lambda proxy integration for {proxy+}
resource "aws_api_gateway_integration" "proxy" {
  for_each                = local.routes
  rest_api_id             = aws_api_gateway_rest_api.main.id
  resource_id             = aws_api_gateway_resource.proxy[each.key].id
  http_method             = aws_api_gateway_method.proxy[each.key].http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = each.value.invoke_arn
}

# Lambda proxy integration for root resource
resource "aws_api_gateway_integration" "root" {
  for_each                = local.routes
  rest_api_id             = aws_api_gateway_rest_api.main.id
  resource_id             = aws_api_gateway_resource.route[each.key].id
  http_method             = aws_api_gateway_method.root[each.key].http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = each.value.invoke_arn
}

# ── CORS preflight (OPTIONS) for all routes ───────────────────────────────────

resource "aws_api_gateway_method" "options_proxy" {
  for_each      = local.routes
  rest_api_id   = aws_api_gateway_rest_api.main.id
  resource_id   = aws_api_gateway_resource.proxy[each.key].id
  http_method   = "OPTIONS"
  authorization = "NONE"
}

resource "aws_api_gateway_integration" "options_proxy" {
  for_each    = local.routes
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.proxy[each.key].id
  http_method = aws_api_gateway_method.options_proxy[each.key].http_method
  type        = "MOCK"
  request_templates = {
    "application/json" = "{\"statusCode\": 200}"
  }
}

resource "aws_api_gateway_method_response" "options_proxy" {
  for_each    = local.routes
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.proxy[each.key].id
  http_method = aws_api_gateway_method.options_proxy[each.key].http_method
  status_code = "200"

  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = true
    "method.response.header.Access-Control-Allow-Methods" = true
    "method.response.header.Access-Control-Allow-Origin"  = true
  }
}

resource "aws_api_gateway_integration_response" "options_proxy" {
  for_each    = local.routes
  rest_api_id = aws_api_gateway_rest_api.main.id
  resource_id = aws_api_gateway_resource.proxy[each.key].id
  http_method = aws_api_gateway_method.options_proxy[each.key].http_method
  status_code = "200"

  response_parameters = {
    "method.response.header.Access-Control-Allow-Headers" = "'Content-Type,X-Amz-Date,Authorization,X-Api-Key,X-Amz-Security-Token'"
    "method.response.header.Access-Control-Allow-Methods" = "'GET,POST,PUT,PATCH,DELETE,OPTIONS'"
    "method.response.header.Access-Control-Allow-Origin"  = "'*'"
  }

  depends_on = [
    aws_api_gateway_integration.options_proxy,
    aws_api_gateway_method_response.options_proxy,
  ]
}

# ── Deployment & Stage ────────────────────────────────────────────────────────

resource "aws_api_gateway_deployment" "main" {
  rest_api_id = aws_api_gateway_rest_api.main.id

  # Redeploy whenever any method or integration changes
  triggers = {
    redeployment = sha1(jsonencode([
      aws_api_gateway_resource.v1,
      aws_api_gateway_resource.route,
      aws_api_gateway_resource.proxy,
      aws_api_gateway_method.proxy,
      aws_api_gateway_method.root,
      aws_api_gateway_integration.proxy,
      aws_api_gateway_integration.root,
    ]))
  }

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_cloudwatch_log_group" "api_access" {
  name              = "/aws/apigateway/${var.prefix}-api"
  retention_in_days = var.log_retention
}

resource "aws_api_gateway_stage" "main" {
  deployment_id = aws_api_gateway_deployment.main.id
  rest_api_id   = aws_api_gateway_rest_api.main.id
  stage_name    = var.env

  depends_on = [aws_api_gateway_account.main]

  access_log_settings {
    destination_arn = aws_cloudwatch_log_group.api_access.arn
    format = jsonencode({
      requestId      = "$context.requestId"
      ip             = "$context.identity.sourceIp"
      caller         = "$context.identity.caller"
      user           = "$context.identity.user"
      requestTime    = "$context.requestTime"
      httpMethod     = "$context.httpMethod"
      resourcePath   = "$context.resourcePath"
      status         = "$context.status"
      protocol       = "$context.protocol"
      responseLength = "$context.responseLength"
      userAgent      = "$context.identity.userAgent"
    })
  }

  xray_tracing_enabled = true
}

# Usage plan with stage-level throttling (REST API v1 approach)
resource "aws_api_gateway_usage_plan" "main" {
  name = "${var.prefix}-usage-plan"

  api_stages {
    api_id = aws_api_gateway_rest_api.main.id
    stage  = aws_api_gateway_stage.main.stage_name
  }

  throttle_settings {
    burst_limit = var.env == "prod" ? 1000 : 100
    rate_limit  = var.env == "prod" ? 500  : 50
  }
}

# Method-level settings: enable CloudWatch metrics and logging
resource "aws_api_gateway_method_settings" "all" {
  rest_api_id = aws_api_gateway_rest_api.main.id
  stage_name  = aws_api_gateway_stage.main.stage_name
  method_path = "*/*"

  settings {
    metrics_enabled    = true
    logging_level      = "INFO"
    data_trace_enabled = var.env != "prod"
  }
}
