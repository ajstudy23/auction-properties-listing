output "frontend_distribution_id" { value = aws_cloudfront_distribution.frontend.id }
output "frontend_distribution_domain" { value = aws_cloudfront_distribution.frontend.domain_name }
output "frontend_hosted_zone_id" { value = aws_cloudfront_distribution.frontend.hosted_zone_id }
output "media_distribution_id" { value = aws_cloudfront_distribution.media.id }
output "media_distribution_domain" { value = aws_cloudfront_distribution.media.domain_name }
output "media_hosted_zone_id" { value = aws_cloudfront_distribution.media.hosted_zone_id }
