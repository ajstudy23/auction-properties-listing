output "table_name" {
  value = aws_dynamodb_table.main.name
}

output "table_arn" {
  value = aws_dynamodb_table.main.arn
}

output "stream_arn" {
  value = aws_dynamodb_table.main.stream_arn
}

output "gsi_arns" {
  description = "Map of GSI name → ARN (for fine-grained IAM policies)"
  value = {
    for gsi in aws_dynamodb_table.main.global_secondary_index :
    gsi.name => "${aws_dynamodb_table.main.arn}/index/${gsi.name}"
  }
}
