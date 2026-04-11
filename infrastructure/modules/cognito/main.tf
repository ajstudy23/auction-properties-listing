resource "aws_cognito_user_pool" "main" {
  name = "${var.prefix}-users"

  # Sign-in via email (username IS the email)
  username_attributes      = ["email"]
  auto_verified_attributes = ["email"]

  # Allow users to also verify their phone number
  user_attribute_update_settings {
    attributes_require_verification_before_update = ["email"]
  }

  # Password policy
  password_policy {
    minimum_length                   = 8
    require_uppercase                = true
    require_lowercase                = true
    require_numbers                  = true
    require_symbols                  = false
    temporary_password_validity_days = 7
  }

  # MFA — OPTIONAL in prod, OFF in dev (avoids SMS validation during tf apply)
  mfa_configuration = var.env == "prod" ? "OPTIONAL" : "OFF"

  dynamic "sms_configuration" {
    for_each = var.env == "prod" ? [1] : []
    content {
      external_id    = "${var.prefix}-cognito-sms"
      sns_caller_arn = var.cognito_sms_role_arn
    }
  }

  dynamic "software_token_mfa_configuration" {
    for_each = var.env == "prod" ? [1] : []
    content {
      enabled = true
    }
  }

  # Account recovery: email (phone number recovery requires SMS to be configured)
  account_recovery_setting {
    recovery_mechanism {
      name     = "verified_email"
      priority = 1
    }

    dynamic "recovery_mechanism" {
      for_each = var.env == "prod" ? [1] : []
      content {
        name     = "verified_phone_number"
        priority = 2
      }
    }
  }

  # Email: use SES in prod, Cognito default in dev (SES domain verification takes time)
  dynamic "email_configuration" {
    for_each = var.env == "prod" ? [1] : []
    content {
      email_sending_account  = "DEVELOPER"
      from_email_address     = var.ses_from_email
      source_arn             = var.ses_source_arn
    }
  }

  # Schema — standard + custom attributes
  schema {
    name                = "email"
    attribute_data_type = "String"
    required            = true
    mutable             = false
    string_attribute_constraints {
      min_length = 5
      max_length = 254
    }
  }

  schema {
    name                = "phone_number"
    attribute_data_type = "String"
    required            = false
    mutable             = true
    string_attribute_constraints {
      min_length = 0
      max_length = 20
    }
  }

  schema {
    name                = "role"
    attribute_data_type = "String"
    required            = false
    mutable             = true
    string_attribute_constraints {
      min_length = 1
      max_length = 20
    }
  }

  schema {
    name                = "city"
    attribute_data_type = "String"
    required            = false
    mutable             = true
    string_attribute_constraints {
      min_length = 0
      max_length = 100
    }
  }

  # Lambda triggers
  lambda_config {
    post_confirmation = var.post_confirmation_lambda_arn

    # Custom auth challenge: phone OTP passwordless login
    define_auth_challenge          = var.custom_auth_lambda_arn
    create_auth_challenge          = var.custom_auth_lambda_arn
    verify_auth_challenge_response = var.custom_auth_lambda_arn
  }

  # Security
  user_pool_add_ons {
    advanced_security_mode = var.env == "prod" ? "ENFORCED" : "AUDIT"
  }

  # Deletion protection — prevents accidental destroy in prod
  deletion_protection = var.env == "prod" ? "ACTIVE" : "INACTIVE"

  tags = var.tags
}

# ── App Client (React SPA — public, no client secret) ─────────────────────────

resource "aws_cognito_user_pool_client" "web" {
  name         = "${var.prefix}-web"
  user_pool_id = aws_cognito_user_pool.main.id

  generate_secret = false

  # Auth flows
  explicit_auth_flows = [
    "ALLOW_USER_SRP_AUTH",       # Email + password
    "ALLOW_CUSTOM_AUTH",         # Custom challenge (phone OTP)
    "ALLOW_REFRESH_TOKEN_AUTH",
  ]

  # Token validity
  access_token_validity  = 1   # hours
  id_token_validity      = 1   # hours
  refresh_token_validity = 30  # days

  token_validity_units {
    access_token  = "hours"
    id_token      = "hours"
    refresh_token = "days"
  }

  # OAuth — Authorization Code + PKCE
  supported_identity_providers = var.google_oauth_client_id != "" ? ["COGNITO", "Google"] : ["COGNITO"]

  depends_on = [aws_cognito_identity_provider.google]

  callback_urls = concat(
    ["https://www.${var.domain_name}/auth/callback"],
    var.env != "prod" ? ["http://localhost:5173/auth/callback"] : []
  )

  logout_urls = concat(
    ["https://www.${var.domain_name}/"],
    var.env != "prod" ? ["http://localhost:5173/"] : []
  )

  allowed_oauth_flows                  = ["code"]
  allowed_oauth_scopes                 = ["email", "openid", "profile", "phone"]
  allowed_oauth_flows_user_pool_client = true

  # Security
  prevent_user_existence_errors = "ENABLED"

  # Read attributes the client can read from the token
  # Omit read/write attributes to allow all (Cognito default)
}

# ── Cognito Hosted UI Domain ───────────────────────────────────────────────────

resource "aws_cognito_user_pool_domain" "main" {
  domain       = "${var.prefix}-auth"
  user_pool_id = aws_cognito_user_pool.main.id
}

# ── Google OAuth Identity Provider ────────────────────────────────────────────

resource "aws_cognito_identity_provider" "google" {
  count = var.google_oauth_client_id != "" ? 1 : 0

  user_pool_id  = aws_cognito_user_pool.main.id
  provider_name = "Google"
  provider_type = "Google"

  provider_details = {
    client_id                     = var.google_oauth_client_id
    client_secret                 = var.google_oauth_client_secret
    authorize_scopes              = "email profile openid"
    authorize_url                 = "https://accounts.google.com/o/oauth2/v2/auth"
    token_url                     = "https://oauth2.googleapis.com/token"
    attributes_url                = "https://www.googleapis.com/oauth2/v3/userinfo"
    attributes_url_add_query_string = "true"
    oidc_issuer                   = "https://accounts.google.com"
  }

  attribute_mapping = {
    email    = "email"
    name     = "name"
    picture  = "picture"
    username = "sub"
  }
}

# ── Cognito User Groups (one per role) ────────────────────────────────────────

locals {
  groups = {
    SUPER_ADMIN  = { precedence = 1, description = "Full platform access including system configuration" }
    ADMIN        = { precedence = 2, description = "Manage listings, users, and enquiries" }
    BROKER       = { precedence = 3, description = "Submit property listings for admin review" }
    INVESTOR     = { precedence = 4, description = "Portfolio tracking and advanced filters" }
    RETAIL_BUYER = { precedence = 5, description = "Browse and enquire on properties (default role)" }
  }
}

resource "aws_cognito_user_group" "roles" {
  for_each = local.groups

  name         = each.key
  user_pool_id = aws_cognito_user_pool.main.id
  description  = each.value.description
  precedence   = each.value.precedence
}
