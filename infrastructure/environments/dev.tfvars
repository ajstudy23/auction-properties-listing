env        = "dev"
aws_region = "ap-south-1"

domain_name = "dev.auctionproperties.in"   # replace with your actual dev domain

ses_from_email = "noreply@auctionproperties.in"
alert_email    = "admin@auctionproperties.in"

lambda_log_retention_days = 14
enable_waf                = false   # skip WAF cost in dev

# Google OAuth: set via TF_VAR_google_oauth_client_id / TF_VAR_google_oauth_client_secret
# or create a secrets.tfvars and pass with -var-file (never commit secrets.tfvars)
