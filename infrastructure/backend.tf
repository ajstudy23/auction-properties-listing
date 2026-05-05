# Remote state backend — S3 bucket must exist before running terraform init.
# Bootstrap once per AWS account:
#   aws s3api create-bucket --bucket auction-properties-tf-state-981861585198 \
#     --region ap-south-1 --create-bucket-configuration LocationConstraint=ap-south-1
#   aws s3api put-bucket-versioning --bucket auction-properties-tf-state-981861585198 \
#     --versioning-configuration Status=Enabled
#   aws s3api put-bucket-encryption --bucket auction-properties-tf-state-981861585198 \
#     --server-side-encryption-configuration \
#     '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"},"BucketKeyEnabled":true}]}'
#   aws s3api put-public-access-block --bucket auction-properties-tf-state-981861585198 \
#     --public-access-block-configuration \
#     BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
#
# Locking uses native S3 conditional writes (use_lockfile = true), which requires
# Terraform >= 1.10. No DynamoDB lock table is needed.

terraform {
  backend "s3" {
    bucket = "auction-properties-tf-state-981861585198"
    # key is set per-environment via -backend-config="key=<env>/terraform.tfstate"
    # e.g. make tf-init ENV=dev  →  key = "dev/terraform.tfstate"
    region       = "ap-south-1"
    encrypt      = true
    use_lockfile = true
  }
}
