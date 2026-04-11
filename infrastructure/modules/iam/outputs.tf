output "lambda_properties_role_arn"        { value = aws_iam_role.lambda["properties"].arn }
output "lambda_users_role_arn"             { value = aws_iam_role.lambda["users"].arn }
output "lambda_enquiries_role_arn"         { value = aws_iam_role.lambda["enquiries"].arn }
output "lambda_submissions_role_arn"       { value = aws_iam_role.lambda["submissions"].arn }
output "lambda_admin_role_arn"             { value = aws_iam_role.lambda["admin"].arn }
output "lambda_post_confirmation_role_arn" { value = aws_iam_role.lambda["post_confirmation"].arn }
output "lambda_ses_bounce_role_arn"        { value = aws_iam_role.lambda["ses_bounce"].arn }
output "cognito_sms_role_arn"              { value = aws_iam_role.cognito_sms.arn }
