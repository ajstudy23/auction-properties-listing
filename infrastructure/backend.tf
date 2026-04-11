# Remote state backend — S3 bucket and DynamoDB lock table must exist before running
# terraform init. Run the bootstrap script once per AWS account:
#   aws s3api create-bucket --bucket auction-properties-tf-state --region ap-south-1 \
#     --create-bucket-configuration LocationConstraint=ap-south-1
#   aws s3api put-bucket-versioning --bucket auction-properties-tf-state \
#     --versioning-configuration Status=Enabled
#   aws s3api put-bucket-encryption --bucket auction-properties-tf-state \
#     --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
#   aws dynamodb create-table --table-name auction-properties-tf-locks \
#     --attribute-definitions AttributeName=LockID,AttributeType=S \
#     --key-schema AttributeName=LockID,KeyType=HASH \
#     --billing-mode PAY_PER_REQUEST --region ap-south-1

terraform {
  backend "s3" {
    bucket         = "auction-properties-tf-state-471112765470"
    # key is set per-environment via -backend-config="key=<env>/terraform.tfstate"
    # e.g. make tf-init ENV=dev  →  key = "dev/terraform.tfstate"
    region         = "ap-south-1"
    dynamodb_table = "auction-properties-tf-locks"
    encrypt        = true
  }
}
