data "aws_iam_policy_document" "lambda_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

# ── Base policy attached to all Lambda roles ───────────────────────────────────

data "aws_iam_policy_document" "lambda_base" {
  statement {
    sid    = "Logs"
    effect = "Allow"
    actions = [
      "logs:CreateLogGroup",
      "logs:CreateLogStream",
      "logs:PutLogEvents",
    ]
    resources = ["arn:aws:logs:*:*:*"]
  }

  statement {
    sid    = "XRay"
    effect = "Allow"
    actions = [
      "xray:PutTraceSegments",
      "xray:PutTelemetryRecords",
      "xray:GetSamplingRules",
      "xray:GetSamplingTargets",
    ]
    resources = ["*"]
  }
}

resource "aws_iam_policy" "lambda_base" {
  name   = "${var.prefix}-lambda-base"
  policy = data.aws_iam_policy_document.lambda_base.json
}

# ── DynamoDB policy (shared read/write) ────────────────────────────────────────

data "aws_iam_policy_document" "dynamodb_readwrite" {
  statement {
    sid    = "DynamoDBTable"
    effect = "Allow"
    actions = [
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:DeleteItem",
      "dynamodb:Query",
      "dynamodb:Scan",
      "dynamodb:BatchGetItem",
      "dynamodb:BatchWriteItem",
      "dynamodb:ConditionCheckItem",
      "dynamodb:TransactWriteItems",
      "dynamodb:TransactGetItems",
    ]
    resources = [
      var.dynamodb_table_arn,
      "${var.dynamodb_table_arn}/index/*",
    ]
  }
}

resource "aws_iam_policy" "dynamodb_readwrite" {
  name   = "${var.prefix}-dynamodb-rw"
  policy = data.aws_iam_policy_document.dynamodb_readwrite.json
}

# ── S3 media policy ────────────────────────────────────────────────────────────

data "aws_iam_policy_document" "s3_media" {
  statement {
    sid    = "MediaBucket"
    effect = "Allow"
    actions = [
      "s3:GetObject",
      "s3:PutObject",
      "s3:DeleteObject",
    ]
    resources = ["${var.media_bucket_arn}/*"]
  }

  statement {
    sid       = "MediaBucketList"
    effect    = "Allow"
    actions   = ["s3:ListBucket"]
    resources = [var.media_bucket_arn]
  }
}

resource "aws_iam_policy" "s3_media" {
  name   = "${var.prefix}-s3-media"
  policy = data.aws_iam_policy_document.s3_media.json
}

# ── SES send policy ────────────────────────────────────────────────────────────

data "aws_iam_policy_document" "ses_send" {
  statement {
    sid    = "SESSend"
    effect = "Allow"
    actions = [
      "ses:SendEmail",
      "ses:SendRawEmail",
      "ses:SendTemplatedEmail",
    ]
    resources = [var.ses_arn, "*"]
  }
}

resource "aws_iam_policy" "ses_send" {
  name   = "${var.prefix}-ses-send"
  policy = data.aws_iam_policy_document.ses_send.json
}

# ── Cognito admin policy (admin Lambda needs to manage users) ──────────────────

data "aws_iam_policy_document" "cognito_admin" {
  statement {
    sid    = "CognitoAdmin"
    effect = "Allow"
    actions = [
      "cognito-idp:AdminGetUser",
      "cognito-idp:AdminUpdateUserAttributes",
      "cognito-idp:AdminAddUserToGroup",
      "cognito-idp:AdminRemoveUserFromGroup",
      "cognito-idp:AdminListGroupsForUser",
      "cognito-idp:AdminDisableUser",
      "cognito-idp:AdminEnableUser",
      "cognito-idp:ListUsers",
    ]
    resources = ["*"]
  }
}

resource "aws_iam_policy" "cognito_admin" {
  name   = "${var.prefix}-cognito-admin"
  policy = data.aws_iam_policy_document.cognito_admin.json
}

# ── Helper: create a role and attach policies ──────────────────────────────────

locals {
  roles = {
    properties = {
      policies = [
        aws_iam_policy.lambda_base.arn,
        aws_iam_policy.dynamodb_readwrite.arn,
        aws_iam_policy.s3_media.arn,
      ]
    }
    users = {
      policies = [
        aws_iam_policy.lambda_base.arn,
        aws_iam_policy.dynamodb_readwrite.arn,
      ]
    }
    enquiries = {
      policies = [
        aws_iam_policy.lambda_base.arn,
        aws_iam_policy.dynamodb_readwrite.arn,
        aws_iam_policy.ses_send.arn,
      ]
    }
    submissions = {
      policies = [
        aws_iam_policy.lambda_base.arn,
        aws_iam_policy.dynamodb_readwrite.arn,
        aws_iam_policy.s3_media.arn,
      ]
    }
    admin = {
      policies = [
        aws_iam_policy.lambda_base.arn,
        aws_iam_policy.dynamodb_readwrite.arn,
        aws_iam_policy.s3_media.arn,
        aws_iam_policy.ses_send.arn,
        aws_iam_policy.cognito_admin.arn,
      ]
    }
    post_confirmation = {
      policies = [
        aws_iam_policy.lambda_base.arn,
        aws_iam_policy.dynamodb_readwrite.arn,
        aws_iam_policy.cognito_admin.arn,
      ]
    }
    ses_bounce = {
      policies = [
        aws_iam_policy.lambda_base.arn,
        aws_iam_policy.dynamodb_readwrite.arn,
      ]
    }
  }
}

resource "aws_iam_role" "lambda" {
  for_each           = local.roles
  name               = "${var.prefix}-lambda-${each.key}"
  assume_role_policy = data.aws_iam_policy_document.lambda_assume.json
}

resource "aws_iam_role_policy_attachment" "lambda" {
  for_each = {
    for combo in flatten([
      for role_key, role_cfg in local.roles : [
        for idx, policy_arn in role_cfg.policies : {
          key        = "${role_key}-${idx}"
          role       = role_key
          policy_arn = policy_arn
        }
      ]
    ]) : combo.key => combo
  }

  role       = aws_iam_role.lambda[each.value.role].name
  policy_arn = each.value.policy_arn
}

# ── Cognito SMS role (Cognito needs this to send SNS SMS) ─────────────────────

data "aws_iam_policy_document" "cognito_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["cognito-idp.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "sts:ExternalId"
      values   = [var.cognito_sms_external_id]
    }
  }
}

resource "aws_iam_role" "cognito_sms" {
  name               = "${var.prefix}-cognito-sms"
  assume_role_policy = data.aws_iam_policy_document.cognito_assume.json
}

resource "aws_iam_role_policy" "cognito_sms" {
  name = "sns-publish"
  role = aws_iam_role.cognito_sms.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["sns:Publish"]
      Resource = "*"
    }]
  })
}
