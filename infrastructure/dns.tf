# ── Route 53 + ACM ────────────────────────────────────────────────────────────
#
# Activates only when var.route53_zone_id is set. The hosted zone is registered
# manually via Route 53 Registrar (or transferred in) — Terraform references it
# via data source rather than managing it.
#
# When active, this file:
#   1. Publishes SES domain verification + DKIM records
#   2. Issues two ACM certificates in us-east-1 (DNS-validated)
#         - frontend cert: <domain> + www.<domain>
#         - media cert:    cdn.<domain>
#   3. Creates Route 53 alias records pointing apex/www → frontend distribution
#      and cdn → media distribution
#
# Counts/for_each on var.route53_zone_id keep this file inert in environments
# without a custom domain (e.g. dev), so the same module set works everywhere.

locals {
  use_custom_domain = var.route53_zone_id != ""

  frontend_aliases = local.use_custom_domain ? [var.domain_name, "www.${var.domain_name}"] : []
  media_aliases    = local.use_custom_domain ? ["cdn.${var.domain_name}"] : []
}

data "aws_route53_zone" "main" {
  count   = local.use_custom_domain ? 1 : 0
  zone_id = var.route53_zone_id
}

# ── SES verification + DKIM ───────────────────────────────────────────────────

resource "aws_route53_record" "ses_verification" {
  count = local.use_custom_domain ? 1 : 0

  zone_id = data.aws_route53_zone.main[0].zone_id
  name    = "_amazonses.${var.domain_name}"
  type    = "TXT"
  ttl     = 600
  records = [module.ses.domain_verification_token]
}

resource "aws_route53_record" "ses_dkim" {
  for_each = local.use_custom_domain ? toset(module.ses.dkim_tokens) : toset([])

  zone_id = data.aws_route53_zone.main[0].zone_id
  name    = "${each.value}._domainkey.${var.domain_name}"
  type    = "CNAME"
  ttl     = 600
  records = ["${each.value}.dkim.amazonses.com"]
}

# ── ACM certificates (must live in us-east-1 for CloudFront) ──────────────────

resource "aws_acm_certificate" "frontend" {
  count    = local.use_custom_domain ? 1 : 0
  provider = aws.us_east_1

  domain_name               = var.domain_name
  subject_alternative_names = ["www.${var.domain_name}"]
  validation_method         = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_acm_certificate" "media" {
  count    = local.use_custom_domain ? 1 : 0
  provider = aws.us_east_1

  domain_name       = "cdn.${var.domain_name}"
  validation_method = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

# DNS validation records — one per unique CNAME the cert asks for.
# allow_overwrite handles the case where apex + www share a validation record.

resource "aws_route53_record" "frontend_cert_validation" {
  for_each = local.use_custom_domain ? {
    for dvo in aws_acm_certificate.frontend[0].domain_validation_options : dvo.domain_name => {
      name   = dvo.resource_record_name
      record = dvo.resource_record_value
      type   = dvo.resource_record_type
    }
  } : {}

  allow_overwrite = true
  zone_id         = data.aws_route53_zone.main[0].zone_id
  name            = each.value.name
  type            = each.value.type
  ttl             = 60
  records         = [each.value.record]
}

resource "aws_route53_record" "media_cert_validation" {
  for_each = local.use_custom_domain ? {
    for dvo in aws_acm_certificate.media[0].domain_validation_options : dvo.domain_name => {
      name   = dvo.resource_record_name
      record = dvo.resource_record_value
      type   = dvo.resource_record_type
    }
  } : {}

  allow_overwrite = true
  zone_id         = data.aws_route53_zone.main[0].zone_id
  name            = each.value.name
  type            = each.value.type
  ttl             = 60
  records         = [each.value.record]
}

resource "aws_acm_certificate_validation" "frontend" {
  count    = local.use_custom_domain ? 1 : 0
  provider = aws.us_east_1

  certificate_arn         = aws_acm_certificate.frontend[0].arn
  validation_record_fqdns = [for r in aws_route53_record.frontend_cert_validation : r.fqdn]
}

resource "aws_acm_certificate_validation" "media" {
  count    = local.use_custom_domain ? 1 : 0
  provider = aws.us_east_1

  certificate_arn         = aws_acm_certificate.media[0].arn
  validation_record_fqdns = [for r in aws_route53_record.media_cert_validation : r.fqdn]
}

# ── Alias records: apex + www → frontend, cdn → media ─────────────────────────

resource "aws_route53_record" "apex_a" {
  count = local.use_custom_domain ? 1 : 0

  zone_id = data.aws_route53_zone.main[0].zone_id
  name    = var.domain_name
  type    = "A"

  alias {
    name                   = module.cloudfront.frontend_distribution_domain
    zone_id                = module.cloudfront.frontend_hosted_zone_id
    evaluate_target_health = false
  }
}

resource "aws_route53_record" "apex_aaaa" {
  count = local.use_custom_domain ? 1 : 0

  zone_id = data.aws_route53_zone.main[0].zone_id
  name    = var.domain_name
  type    = "AAAA"

  alias {
    name                   = module.cloudfront.frontend_distribution_domain
    zone_id                = module.cloudfront.frontend_hosted_zone_id
    evaluate_target_health = false
  }
}

resource "aws_route53_record" "www_a" {
  count = local.use_custom_domain ? 1 : 0

  zone_id = data.aws_route53_zone.main[0].zone_id
  name    = "www.${var.domain_name}"
  type    = "A"

  alias {
    name                   = module.cloudfront.frontend_distribution_domain
    zone_id                = module.cloudfront.frontend_hosted_zone_id
    evaluate_target_health = false
  }
}

resource "aws_route53_record" "www_aaaa" {
  count = local.use_custom_domain ? 1 : 0

  zone_id = data.aws_route53_zone.main[0].zone_id
  name    = "www.${var.domain_name}"
  type    = "AAAA"

  alias {
    name                   = module.cloudfront.frontend_distribution_domain
    zone_id                = module.cloudfront.frontend_hosted_zone_id
    evaluate_target_health = false
  }
}

resource "aws_route53_record" "cdn_a" {
  count = local.use_custom_domain ? 1 : 0

  zone_id = data.aws_route53_zone.main[0].zone_id
  name    = "cdn.${var.domain_name}"
  type    = "A"

  alias {
    name                   = module.cloudfront.media_distribution_domain
    zone_id                = module.cloudfront.media_hosted_zone_id
    evaluate_target_health = false
  }
}

resource "aws_route53_record" "cdn_aaaa" {
  count = local.use_custom_domain ? 1 : 0

  zone_id = data.aws_route53_zone.main[0].zone_id
  name    = "cdn.${var.domain_name}"
  type    = "AAAA"

  alias {
    name                   = module.cloudfront.media_distribution_domain
    zone_id                = module.cloudfront.media_hosted_zone_id
    evaluate_target_health = false
  }
}
