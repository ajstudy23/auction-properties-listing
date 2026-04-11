# Data Model

DynamoDB single-table design reference for AuctionProperties.in.

---

## Table of Contents

1. [Table Overview](#table-overview)
2. [Primary Key Patterns](#primary-key-patterns)
3. [Global Secondary Indexes](#global-secondary-indexes)
4. [Entity: Property](#entity-property)
5. [Entity: User Profile](#entity-user-profile)
6. [Entity: Enquiry](#entity-enquiry)
7. [Entity: Saved Property](#entity-saved-property)
8. [Entity: Broker Submission](#entity-broker-submission)
9. [Entity: Search Alert](#entity-search-alert)
10. [Entity: Feature Flag](#entity-feature-flag)
11. [Entity: Audit Log](#entity-audit-log)
12. [Access Patterns](#access-patterns)

---

## Table Overview

| Attribute | Value |
|---|---|
| Table name | `auction-properties-{env}-table` |
| Billing | On-demand (PAY_PER_REQUEST) |
| Hash key | `PK` (String) |
| Range key | `SK` (String) |
| Streams | Enabled — `NEW_AND_OLD_IMAGES` |
| Point-in-time recovery | Enabled |
| Deletion protection | Enabled |
| TTL attribute | `ttl_expiry` |
| GSI count | 9 |

---

## Primary Key Patterns

| Entity | PK | SK |
|---|---|---|
| Property | `PROPERTY#{property_id}` | `METADATA` |
| User Profile | `USER#{user_id}` | `PROFILE` |
| Enquiry | `USER#{user_id}` | `ENQUIRY#{enquiry_id}` |
| Saved Property | `USER#{user_id}` | `SAVED#{property_id}` |
| Broker Submission | `USER#{broker_id}` | `SUBMISSION#{submission_id}` |
| Search Alert | `USER#{user_id}` | `ALERT#{alert_id}` |
| Feature Flag | `CONFIG#FEATURE_FLAGS` | `FLAG#{flag_name}` |
| Audit Log | `AUDIT#{entity_type}#{entity_id}` | `LOG#{created_at}#{log_id}` |

> `user_id` is the Cognito sub (UUID). All IDs except audit log IDs are [ULIDs](https://github.com/ulid/spec) — sortable, time-ordered unique identifiers.

---

## Global Secondary Indexes

### GSI1-StateCity

Browse properties by geographic area.

| Key | Pattern |
|---|---|
| Hash | `GSI1PK = STATE#{state_code}` |
| Range | `GSI1SK = CITY#{city_slug}#{property_id}` |

**Used by:** `GET /v1/properties?state=MH&city=mumbai`

---

### GSI2-Bank

Browse properties by lender (bank), sorted by auction date.

| Key | Pattern |
|---|---|
| Hash | `GSI2PK = BANK#{bank_slug}` |
| Range | `GSI2SK = AUCTION_DATE#{ISO-date}#{property_id}` |

**Used by:** `GET /v1/properties?bank=state-bank-of-india`

---

### GSI3-PropertyType

Browse by property type (residential, commercial, etc.) filtered by status.

| Key | Pattern |
|---|---|
| Hash | `GSI3PK = PROP_TYPE#{property_type}` |
| Range | `GSI3SK = STATUS#{status}#AUCTION_DATE#{date}#{property_id}` |

**Used by:** `GET /v1/properties?type=residential`

---

### GSI4-Status

All properties by status, sorted by auction date. This is the primary browse index.

| Key | Pattern |
|---|---|
| Hash | `GSI4PK = STATUS#{status}` |
| Range | `GSI4SK = AUCTION_DATE#{ISO-date}#{property_id}` |

**Used by:** `GET /v1/properties` (default — queries `STATUS#active`)

---

### GSI5-UserEmail

Look up a user profile by email address. Used by the post-confirmation trigger.

| Key | Pattern |
|---|---|
| Hash | `GSI5PK = EMAIL#{email_lowercase}` |
| Range | `GSI5SK = USER#{user_id}` |

**Used by:** Post-confirmation Lambda trigger to find existing user records

---

### GSI6-PropertyEnquiries

All enquiries for a specific property.

| Key | Pattern |
|---|---|
| Hash | `GSI6PK = PROPERTY#{property_id}` |
| Range | `GSI6SK = ENQUIRY#{created_at}#{enquiry_id}` |

**Used by:** `GET /v1/admin/enquiries?property_id=...`

---

### GSI7-EnquiryStatus

All enquiries filtered by status (new, read, responded, closed). Admin enquiry queue.

| Key | Pattern |
|---|---|
| Hash | `GSI7PK = ENQUIRY_STATUS#{status}` |
| Range | `GSI7SK = CREATED_AT#{created_at}#{enquiry_id}` |

**Used by:** `GET /v1/admin/enquiries?status=new`

---

### GSI8-SubmissionStatus

All broker submissions filtered by status. Admin review queue.

| Key | Pattern |
|---|---|
| Hash | `GSI8PK = SUBMISSION_STATUS#{status}` |
| Range | `GSI8SK = CREATED_AT#{created_at}#{submission_id}` |

**Used by:** `GET /v1/admin/submissions?status=pending`

---

### GSI9-ActiveAlerts

All active search alerts. Used for alert matching (Phase 2).

| Key | Pattern |
|---|---|
| Hash | `GSI9PK = ALERT_ACTIVE#true` |
| Range | `GSI9SK = CREATED_AT#{created_at}#{alert_id}` |

**Used by:** Alert matching Lambda (Phase 2 feature)

---

## Entity: Property

**PK:** `PROPERTY#{property_id}` — **SK:** `METADATA`

```
entity_type         = "PROPERTY"
property_id         String (ULID)
status              "draft" | "active" | "archived" | "expired"
title               String
description         String (optional)
property_type       "residential" | "commercial" | "industrial" | "land" | "vehicle" | "other"
sub_type            String (optional) — see AssetSubType enum
bank_name           String
bank_slug           String — slugified bank_name
branch_name         String (optional)
branch_address      String (optional)
contact_person      String (optional)
contact_phone       String (optional)
drt_case_ref        String (optional)
address             String
pincode             String — 6-digit Indian pincode
city                String
city_slug           String
state               String
state_code          String — 2-3 char state code
latitude            Number (optional)
longitude           Number (optional)
reserve_price       Number — DynamoDB Decimal (stored as Decimal, not float)
emd_amount          Number — DynamoDB Decimal (optional)
auction_date        String — ISO date, e.g. "2026-04-23"
auction_time        String (optional) — e.g. "11:00"
auction_mode        "physical" | "online" | "sarfaesi"
auction_platform_url String (optional)
area_sqft           Number (optional)
floor               Number (optional)
property_age_years  Number (optional)
possession_status   "vacant" | "occupied" (optional)
images              List[String] — CloudFront CDN URLs
videos              List[String] — CloudFront CDN URLs
documents           List[Map] — [{key, name, doc_type, uploaded_at}]
view_count          Number
submitted_by_broker_id  String (optional) — if created via broker submission
created_by_admin_id     String (optional) — if created directly by admin
created_at          String — ISO datetime
updated_at          String — ISO datetime
GSI1PK              "STATE#{state_code}"
GSI1SK              "CITY#{city_slug}#{property_id}"
GSI2PK              "BANK#{bank_slug}"
GSI2SK              "AUCTION_DATE#{auction_date}#{property_id}"
GSI3PK              "PROP_TYPE#{property_type}"
GSI3SK              "STATUS#{status}#AUCTION_DATE#{auction_date}#{property_id}"
GSI4PK              "STATUS#{status}"
GSI4SK              "AUCTION_DATE#{auction_date}#{property_id}"
```

---

## Entity: User Profile

**PK:** `USER#{user_id}` — **SK:** `PROFILE`

```
entity_type   = "USER"
user_id       String — Cognito sub (UUID)
email         String
full_name     String (optional)
phone         String (optional)
role          "RETAIL_BUYER" | "BROKER" | "INVESTOR" | "ADMIN" | "SUPER_ADMIN"
city          String (optional)
state         String (optional)
is_active     Boolean
created_at    String — ISO datetime
GSI5PK        "EMAIL#{email_lowercase}"
GSI5SK        "USER#{user_id}"
```

---

## Entity: Enquiry

**PK:** `USER#{user_id}` — **SK:** `ENQUIRY#{enquiry_id}`

```
entity_type   = "ENQUIRY"
enquiry_id    String (ULID)
user_id       String — Cognito sub
property_id   String
message       String (10–2000 chars)
status        "new" | "read" | "responded" | "closed"
admin_notes   String (optional) — admin's reply
created_at    String — ISO datetime
updated_at    String — ISO datetime
GSI6PK        "PROPERTY#{property_id}"
GSI6SK        "ENQUIRY#{created_at}#{enquiry_id}"
GSI7PK        "ENQUIRY_STATUS#{status}"
GSI7SK        "CREATED_AT#{created_at}#{enquiry_id}"
```

---

## Entity: Saved Property

**PK:** `USER#{user_id}` — **SK:** `SAVED#{property_id}`

```
entity_type   = "SAVED_PROPERTY"
user_id       String
property_id   String
saved_at      String — ISO datetime
```

> When listing saved properties, the service enriches this thin record with full property data via a `batch_get_item` call on `PROPERTY#{property_id}` / `METADATA`.

---

## Entity: Broker Submission

**PK:** `USER#{broker_id}` — **SK:** `SUBMISSION#{submission_id}`

```
entity_type        = "BROKER_SUBMISSION"
submission_id      String (ULID)
broker_id          String — Cognito sub
raw_property_data  Map — all PropertyBase fields as submitted
status             "draft" | "pending" | "approved" | "rejected"
admin_notes        String (optional) — set on rejection
linked_property_id String (optional) — set on approval
images             List[String] — CloudFront CDN URLs (uploaded before submission)
videos             List[String] — CloudFront CDN URLs
documents          List[Map] — [{key, name, doc_type, uploaded_at}]
created_at         String — ISO datetime
updated_at         String — ISO datetime
GSI8PK             "SUBMISSION_STATUS#{status}"
GSI8SK             "CREATED_AT#{created_at}#{submission_id}"
```

> Media fields (`images`, `videos`, `documents`) are stored at the top level of the submission item, not inside `raw_property_data`. On approval, they are copied to the new Property record.

---

## Entity: Search Alert

**PK:** `USER#{user_id}` — **SK:** `ALERT#{alert_id}`

```
entity_type   = "SEARCH_ALERT"
alert_id      String (ULID)
user_id       String
name          String (1–100 chars)
filters       Map:
  state_code      String (optional)
  city_slug       String (optional)
  property_type   String (optional)
  min_price       Number (optional)
  max_price       Number (optional)
  bank_slug       String (optional)
  auction_mode    String (optional)
is_active     Boolean
frequency     "instant" | "daily" | "weekly"
created_at    String — ISO datetime
updated_at    String — ISO datetime
GSI9PK        "ALERT_ACTIVE#true"  (only when is_active=true)
GSI9SK        "CREATED_AT#{created_at}#{alert_id}"
```

---

## Entity: Feature Flag

**PK:** `CONFIG#FEATURE_FLAGS` — **SK:** `FLAG#{flag_name}`

```
entity_type   = "FEATURE_FLAG"
flag_name     String — e.g. "broker_submissions_enabled"
is_enabled    Boolean
description   String (optional)
updated_by    String (optional) — user_id of admin who last changed it
updated_at    String — ISO datetime
```

**Available flags:**

| flag_name | Default | Description |
|---|---|---|
| `user_registration_open` | true | Allow new user registrations |
| `broker_submissions_enabled` | true | Allow brokers to submit properties |
| `google_login_enabled` | true | Show Google sign-in option |
| `alerts_enabled` | true | Enable search alerts feature |
| `map_view_enabled` | false | Enable map view on search page |

---

## Entity: Audit Log

**PK:** `AUDIT#{entity_type}#{entity_id}` — **SK:** `LOG#{created_at}#{log_id}`

```
entity_type      = "AUDIT_LOG"
log_id           String (ULID)
actor_user_id    String — who performed the action
action           String — e.g. "APPROVE_SUBMISSION", "REJECT_SUBMISSION", "UPDATE_FLAG"
entity_type_ref  String — entity being acted upon ("SUBMISSION", "PROPERTY", "FEATURE_FLAG")
entity_id        String — ID of the entity
created_at       String — ISO datetime
ttl_expiry       Number — Unix timestamp, 2 years from creation (auto-deleted by DynamoDB)
```

**Logged actions:**

| Action | Trigger |
|---|---|
| `APPROVE_SUBMISSION` | Admin approves a broker submission |
| `REJECT_SUBMISSION` | Admin rejects a broker submission |
| `UPDATE_FLAG` | Admin updates a feature flag |

---

## Access Patterns

### Properties

| Pattern | Index | Key Condition |
|---|---|---|
| Get property by ID | Primary | `PK = PROPERTY#{id}` AND `SK = METADATA` |
| Browse all active properties | GSI4 | `GSI4PK = STATUS#active`, sorted by `GSI4SK` |
| Browse by state | GSI1 | `GSI1PK = STATE#{state_code}` |
| Browse by state + city | GSI1 | `GSI1PK = STATE#{state_code}` AND `GSI1SK begins_with CITY#{city_slug}` |
| Browse by bank | GSI2 | `GSI2PK = BANK#{bank_slug}` |
| Browse by type | GSI3 | `GSI3PK = PROP_TYPE#{type}` |
| Count active properties | GSI4 | `GSI4PK = STATUS#active`, `Select=COUNT` |

### Users

| Pattern | Index | Key Condition |
|---|---|---|
| Get user profile | Primary | `PK = USER#{user_id}` AND `SK = PROFILE` |
| Find user by email | GSI5 | `GSI5PK = EMAIL#{email}` |
| List user's enquiries | Primary | `PK = USER#{user_id}` AND `SK begins_with ENQUIRY#` |
| List user's saved properties | Primary | `PK = USER#{user_id}` AND `SK begins_with SAVED#` |
| List user's alerts | Primary | `PK = USER#{user_id}` AND `SK begins_with ALERT#` |

### Submissions

| Pattern | Index | Key Condition |
|---|---|---|
| Get submission by broker | Primary | `PK = USER#{broker_id}` AND `SK = SUBMISSION#{id}` |
| List broker's submissions | Primary | `PK = USER#{broker_id}` AND `SK begins_with SUBMISSION#` |
| Admin: pending queue | GSI8 | `GSI8PK = SUBMISSION_STATUS#pending` |
| Admin: find by ID (any status) | GSI8 | Query each status GSI with filter on `submission_id` |

### Enquiries

| Pattern | Index | Key Condition |
|---|---|---|
| All enquiries for a property | GSI6 | `GSI6PK = PROPERTY#{property_id}` |
| Admin: enquiries by status | GSI7 | `GSI7PK = ENQUIRY_STATUS#{status}` |

### Admin

| Pattern | Index | Key Condition |
|---|---|---|
| Audit log for an entity | Primary | `PK = AUDIT#{type}#{id}`, sorted by `SK` descending |
| Feature flags | Primary | `PK = CONFIG#FEATURE_FLAGS` |
| Dashboard stats | GSI4, GSI7, GSI8 | `SELECT COUNT` queries on each |
