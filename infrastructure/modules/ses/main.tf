resource "aws_ses_domain_identity" "main" {
  domain = var.domain_name
}

resource "aws_ses_domain_dkim" "main" {
  domain = aws_ses_domain_identity.main.domain
}

# Configuration set — track bounces, complaints, and deliveries
resource "aws_ses_configuration_set" "main" {
  name = "${var.prefix}-emails"

  delivery_options {
    tls_policy = "Require"
  }

  reputation_metrics_enabled = true
  sending_enabled            = true
}

# SNS topic for bounce/complaint events
resource "aws_sns_topic" "ses_events" {
  name = "${var.prefix}-ses-events"
}

resource "aws_ses_event_destination" "sns" {
  name                   = "sns-bounce-complaint"
  configuration_set_name = aws_ses_configuration_set.main.name
  enabled                = true

  matching_types = ["bounce", "complaint", "reject"]

  sns_destination {
    topic_arn = aws_sns_topic.ses_events.arn
  }
}

# Email identity for noreply and support addresses
resource "aws_ses_email_identity" "addresses" {
  for_each = toset(["noreply@${var.domain_name}", var.alert_email])
  email    = each.value
}
