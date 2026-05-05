terraform {
  required_providers {
    aws = {
      source                = "hashicorp/aws"
      configuration_aliases = [aws.us_east_1]
    }
  }
}

# ── WAFv2 Web ACL (must be in us-east-1 for CloudFront) ──────────────────────

resource "aws_wafv2_web_acl" "frontend" {
  count    = var.enable_waf ? 1 : 0
  provider = aws.us_east_1

  name  = "${var.prefix}-frontend-waf"
  scope = "CLOUDFRONT"

  default_action {
    allow {}
  }

  rule {
    name     = "AWSManagedRulesCommonRuleSet"
    priority = 1
    override_action {
      none {}
    }
    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesCommonRuleSet"
        vendor_name = "AWS"
      }
    }
    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "${var.prefix}-common-rules"
      sampled_requests_enabled   = true
    }
  }

  rule {
    name     = "RateLimit"
    priority = 2
    action {
      block {}
    }
    statement {
      rate_based_statement {
        limit              = 2000
        aggregate_key_type = "IP"
      }
    }
    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "${var.prefix}-rate-limit"
      sampled_requests_enabled   = true
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "${var.prefix}-frontend"
    sampled_requests_enabled   = true
  }
}

# ── Origin Access Control ─────────────────────────────────────────────────────

resource "aws_cloudfront_origin_access_control" "frontend" {
  name                              = "${var.prefix}-frontend-oac"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_origin_access_control" "media" {
  name                              = "${var.prefix}-media-oac"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# ── Frontend Distribution ─────────────────────────────────────────────────────

resource "aws_cloudfront_distribution" "frontend" {
  enabled         = true
  is_ipv6_enabled = true
  # No default_root_object — CloudFront skips viewer-request functions for the
  # default root object, which would let the apex / bypass our www redirect.
  # The spa_rewrite function rewrites '/' → '/index.html' itself.
  comment     = "${var.prefix} React SPA"
  price_class = "PriceClass_All"
  aliases     = var.frontend_aliases

  web_acl_id = var.enable_waf ? aws_wafv2_web_acl.frontend[0].arn : null

  origin {
    domain_name              = var.frontend_bucket_regional_domain
    origin_id                = "s3-frontend"
    origin_access_control_id = aws_cloudfront_origin_access_control.frontend.id
  }

  default_cache_behavior {
    target_origin_id       = "s3-frontend"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true

    cache_policy_id          = data.aws_cloudfront_cache_policy.optimized.id
    origin_request_policy_id = data.aws_cloudfront_origin_request_policy.cors_s3.id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.spa_rewrite.arn
    }
  }

  # index.html: no-cache so users always get latest after deploys
  ordered_cache_behavior {
    path_pattern           = "/index.html"
    target_origin_id       = "s3-frontend"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true

    cache_policy_id = data.aws_cloudfront_cache_policy.disabled.id
  }

  # SPA routing: return index.html for 403/404 (client-side routing)
  custom_error_response {
    error_code            = 403
    response_code         = 200
    response_page_path    = "/index.html"
    error_caching_min_ttl = 0
  }

  custom_error_response {
    error_code            = 404
    response_code         = 200
    response_page_path    = "/index.html"
    error_caching_min_ttl = 0
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = var.frontend_acm_certificate_arn == ""
    acm_certificate_arn            = var.frontend_acm_certificate_arn != "" ? var.frontend_acm_certificate_arn : null
    ssl_support_method             = var.frontend_acm_certificate_arn != "" ? "sni-only" : null
    minimum_protocol_version       = var.frontend_acm_certificate_arn != "" ? "TLSv1.2_2021" : null
  }
}

# CloudFront Function: apex → www redirect + SPA routing.
# Runs on viewer-request. Apex hosts (no "www.") return a 301 to www so we have
# a single canonical origin — fixes the CORS mismatch where Lambdas only allow
# https://www.<domain>. Paths without a file extension fall through to index.html
# for client-side React Router.
resource "aws_cloudfront_function" "spa_rewrite" {
  name    = "${var.prefix}-spa-rewrite"
  runtime = "cloudfront-js-2.0"
  publish = true

  code = <<-EOF
    var APEX = '${var.domain_name}';
    var WWW  = 'www.${var.domain_name}';

    function handler(event) {
      var request = event.request;
      var host = request.headers.host && request.headers.host.value;

      // Canonicalize apex → www (only fires when a custom domain is in use)
      if (APEX && host === APEX) {
        var qs = request.querystring && Object.keys(request.querystring).length
          ? '?' + Object.keys(request.querystring).map(function (k) {
              var v = request.querystring[k].value;
              return encodeURIComponent(k) + '=' + encodeURIComponent(v);
            }).join('&')
          : '';
        return {
          statusCode: 301,
          statusDescription: 'Moved Permanently',
          headers: { location: { value: 'https://' + WWW + request.uri + qs } }
        };
      }

      // SPA routing: paths with a file extension pass through; everything else
      // is served as index.html so React Router can handle it client-side.
      var uri = request.uri;
      if (uri.match(/\.[a-zA-Z0-9]+$/)) {
        return request;
      }
      request.uri = '/index.html';
      return request;
    }
  EOF
}

# ── Media Distribution ────────────────────────────────────────────────────────

resource "aws_cloudfront_distribution" "media" {
  enabled         = true
  is_ipv6_enabled = true
  comment         = "${var.prefix} property images"
  price_class     = "PriceClass_All"
  aliases         = var.media_aliases

  origin {
    domain_name              = var.media_bucket_regional_domain
    origin_id                = "s3-media"
    origin_access_control_id = aws_cloudfront_origin_access_control.media.id
  }

  default_cache_behavior {
    target_origin_id       = "s3-media"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true

    # Long TTL for images (1 year); images are immutable once uploaded
    cache_policy_id = data.aws_cloudfront_cache_policy.optimized.id
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = var.media_acm_certificate_arn == ""
    acm_certificate_arn            = var.media_acm_certificate_arn != "" ? var.media_acm_certificate_arn : null
    ssl_support_method             = var.media_acm_certificate_arn != "" ? "sni-only" : null
    minimum_protocol_version       = var.media_acm_certificate_arn != "" ? "TLSv1.2_2021" : null
  }
}

# ── S3 Bucket Policies (allow CloudFront OAC) ─────────────────────────────────

data "aws_iam_policy_document" "frontend_bucket" {
  statement {
    sid       = "AllowCloudFrontServicePrincipal"
    effect    = "Allow"
    actions   = ["s3:GetObject"]
    resources = ["arn:aws:s3:::${var.frontend_bucket_id}/*"]
    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.frontend.arn]
    }
  }
}

resource "aws_s3_bucket_policy" "frontend" {
  bucket = var.frontend_bucket_id
  policy = data.aws_iam_policy_document.frontend_bucket.json
}

data "aws_iam_policy_document" "media_bucket" {
  statement {
    sid       = "AllowCloudFrontServicePrincipal"
    effect    = "Allow"
    actions   = ["s3:GetObject"]
    resources = ["arn:aws:s3:::${var.media_bucket_id}/*"]
    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.media.arn]
    }
  }
}

resource "aws_s3_bucket_policy" "media" {
  bucket = var.media_bucket_id
  policy = data.aws_iam_policy_document.media_bucket.json
}

# ── Managed Cache / Request Policies ──────────────────────────────────────────

data "aws_cloudfront_cache_policy" "optimized" {
  name = "Managed-CachingOptimized"
}

data "aws_cloudfront_cache_policy" "disabled" {
  name = "Managed-CachingDisabled"
}

data "aws_cloudfront_origin_request_policy" "cors_s3" {
  name = "Managed-CORS-S3Origin"
}
