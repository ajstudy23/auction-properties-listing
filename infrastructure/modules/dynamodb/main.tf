resource "aws_dynamodb_table" "main" {
  name         = var.table_name
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "PK"
  range_key    = "SK"

  # ── Primary Keys ──────────────────────────────────────────────────────────
  attribute {
    name = "PK"
    type = "S"
  }
  attribute {
    name = "SK"
    type = "S"
  }

  # ── GSI Keys (all attributes used across 9 GSIs) ─────────────────────────
  attribute {
    name = "GSI1PK"
    type = "S"
  }
  attribute {
    name = "GSI1SK"
    type = "S"
  }
  attribute {
    name = "GSI2PK"
    type = "S"
  }
  attribute {
    name = "GSI2SK"
    type = "S"
  }
  attribute {
    name = "GSI3PK"
    type = "S"
  }
  attribute {
    name = "GSI3SK"
    type = "S"
  }
  attribute {
    name = "GSI4PK"
    type = "S"
  }
  attribute {
    name = "GSI4SK"
    type = "S"
  }
  attribute {
    name = "GSI5PK"
    type = "S"
  }
  attribute {
    name = "GSI5SK"
    type = "S"
  }
  attribute {
    name = "GSI6PK"
    type = "S"
  }
  attribute {
    name = "GSI6SK"
    type = "S"
  }
  attribute {
    name = "GSI7PK"
    type = "S"
  }
  attribute {
    name = "GSI7SK"
    type = "S"
  }
  attribute {
    name = "GSI8PK"
    type = "S"
  }
  attribute {
    name = "GSI8SK"
    type = "S"
  }
  attribute {
    name = "GSI9PK"
    type = "S"
  }
  attribute {
    name = "GSI9SK"
    type = "S"
  }

  # ── GSI1: Browse properties by state / city ───────────────────────────────
  # PK = STATE#<state_code>  SK = CITY#<city_slug>#<property_id>
  global_secondary_index {
    name            = "GSI1-StateCity"
    hash_key        = "GSI1PK"
    range_key       = "GSI1SK"
    projection_type = "ALL"
  }

  # ── GSI2: Browse properties by bank / lender ─────────────────────────────
  # PK = BANK#<bank_slug>  SK = AUCTION_DATE#<ISO-date>#<property_id>
  global_secondary_index {
    name            = "GSI2-Bank"
    hash_key        = "GSI2PK"
    range_key       = "GSI2SK"
    projection_type = "ALL"
  }

  # ── GSI3: Browse properties by type ──────────────────────────────────────
  # PK = PROP_TYPE#<type>  SK = STATUS#<status>#<auction_date>#<property_id>
  global_secondary_index {
    name            = "GSI3-PropertyType"
    hash_key        = "GSI3PK"
    range_key       = "GSI3SK"
    projection_type = "ALL"
  }

  # ── GSI4: All listings by status (main browse / admin all-listings) ───────
  # PK = STATUS#<status>  SK = AUCTION_DATE#<ISO-date>#<property_id>
  global_secondary_index {
    name            = "GSI4-Status"
    hash_key        = "GSI4PK"
    range_key       = "GSI4SK"
    projection_type = "ALL"
  }

  # ── GSI5: User lookup by email (Cognito post-confirmation trigger) ─────────
  # PK = EMAIL#<email>  SK = USER#<cognito_sub>
  global_secondary_index {
    name            = "GSI5-UserEmail"
    hash_key        = "GSI5PK"
    range_key       = "GSI5SK"
    projection_type = "ALL"
  }

  # ── GSI6: All enquiries for a property (admin view) ───────────────────────
  # PK = PROPERTY#<property_id>  SK = ENQUIRY#<created_at>#<enquiry_id>
  global_secondary_index {
    name            = "GSI6-PropertyEnquiries"
    hash_key        = "GSI6PK"
    range_key       = "GSI6SK"
    projection_type = "ALL"
  }

  # ── GSI7: Enquiries by status (admin queue) ───────────────────────────────
  # PK = ENQUIRY_STATUS#<status>  SK = CREATED_AT#<created_at>#<enquiry_id>
  global_secondary_index {
    name            = "GSI7-EnquiryStatus"
    hash_key        = "GSI7PK"
    range_key       = "GSI7SK"
    projection_type = "ALL"
  }

  # ── GSI8: Broker submissions by status (admin review queue) ───────────────
  # PK = SUBMISSION_STATUS#<status>  SK = CREATED_AT#<created_at>#<submission_id>
  global_secondary_index {
    name            = "GSI8-SubmissionStatus"
    hash_key        = "GSI8PK"
    range_key       = "GSI8SK"
    projection_type = "ALL"
  }

  # ── GSI9: Active search alerts (Phase 2 — alert matching) ─────────────────
  # PK = ALERT_ACTIVE#true  SK = CREATED_AT#<created_at>#<alert_id>
  global_secondary_index {
    name            = "GSI9-ActiveAlerts"
    hash_key        = "GSI9PK"
    range_key       = "GSI9SK"
    projection_type = "ALL"
  }

  # ── Reliability & Security ────────────────────────────────────────────────

  point_in_time_recovery {
    enabled = true
  }

  server_side_encryption {
    enabled = true
    # Uses AWS-managed key by default (free). Switch to KMS CMK for prod if needed.
  }

  # DynamoDB Streams — NEW_AND_OLD_IMAGES for Phase 2 alert processing
  stream_enabled   = true
  stream_view_type = "NEW_AND_OLD_IMAGES"

  # TTL — used on AUDIT_LOG items (auto-expire after 2 years)
  ttl {
    attribute_name = "ttl_expiry"
    enabled        = true
  }

  deletion_protection_enabled = true

  lifecycle {
    # Prevent accidental table destruction — must be explicitly overridden
    prevent_destroy = true
    ignore_changes  = [deletion_protection_enabled]
  }
}
