# API Reference

REST API for AuctionProperties.in. All endpoints are under the API Gateway base URL.

**Base URL:** `https://{api_id}.execute-api.ap-south-1.amazonaws.com/{env}/v1`

---

## Endpoint Summary

47 endpoints across 5 Lambda functions. Auth column shows the minimum role required.

### Properties Lambda

| Method | Endpoint | Auth | Notes |
|---|---|---|---|
| GET | `/v1/health` | None | Health check |
| GET | `/v1/meta/banks` | None | List banks |
| GET | `/v1/meta/cities` | None | List cities |
| GET | `/v1/meta/property-types` | None | List property types |
| GET | `/v1/properties` | None | Browse listings with filters |
| GET | `/v1/properties/:id` | None | Single property detail |
| POST | `/v1/properties` | ADMIN | Create property |
| PUT | `/v1/properties/:id` | ADMIN | Update property |
| PATCH | `/v1/properties/:id/status` | ADMIN | Change status |
| DELETE | `/v1/properties/:id` | SUPER_ADMIN | Permanent delete |
| GET | `/v1/properties/:id/images` | None | List image URLs |
| POST | `/v1/properties/:id/images` | ADMIN | Presigned upload URL |
| DELETE | `/v1/properties/:id/images/:key` | ADMIN | Delete image |
| GET | `/v1/properties/:id/videos` | None | List video URLs |
| POST | `/v1/properties/:id/videos` | ADMIN | Presigned upload URL |
| DELETE | `/v1/properties/:id/videos/:key` | ADMIN | Delete video |
| GET | `/v1/properties/:id/documents` | Any auth | Login required — prevents crawler indexing of legal docs |
| POST | `/v1/properties/:id/documents` | ADMIN | Presigned upload URL |
| DELETE | `/v1/properties/:id/documents/:key` | ADMIN | Delete document |

### Users Lambda

| Method | Endpoint | Auth | Notes |
|---|---|---|---|
| GET | `/v1/users/me` | Any auth | Own profile |
| PUT | `/v1/users/me` | Any auth | Update own profile |
| GET | `/v1/users/me/saved-properties` | Any auth | Saved listings (enriched with full property data) |
| POST | `/v1/users/me/saved-properties` | Any auth | Save a property |
| DELETE | `/v1/users/me/saved-properties/:id` | Any auth | Unsave a property |
| GET | `/v1/users/me/enquiries` | Any auth | Own enquiry history |
| GET | `/v1/users/me/alerts` | Any auth | Own search alerts |
| POST | `/v1/users/me/alerts` | Any auth | Create alert |
| PUT | `/v1/users/me/alerts/:id` | Any auth | Update alert |
| DELETE | `/v1/users/me/alerts/:id` | Any auth | Delete alert |
| GET | `/v1/users` | ADMIN | List all users |
| GET | `/v1/users/:id` | ADMIN | Get user by ID |
| PATCH | `/v1/users/:id/role` | SUPER_ADMIN | Change user role |
| PATCH | `/v1/users/:id/status` | ADMIN | Enable/disable user |

### Enquiries Lambda

| Method | Endpoint | Auth | Notes |
|---|---|---|---|
| POST | `/v1/enquiries` | Any auth | Submit enquiry |
| GET | `/v1/enquiries/:id` | Any auth | Users see own only; ownership checked in service code |
| PATCH | `/v1/enquiries/:id/status` | ADMIN | Update status (new/read/responded/closed) |
| POST | `/v1/enquiries/:id/reply` | ADMIN | Send reply email to user |

### Submissions Lambda

| Method | Endpoint | Auth | Notes |
|---|---|---|---|
| POST | `/v1/submissions` | BROKER | Create submission |
| GET | `/v1/submissions` | BROKER | Own submissions only |
| GET | `/v1/submissions/:id` | BROKER | Own submission only |
| PUT | `/v1/submissions/:id` | BROKER | Update (pending status only) |
| DELETE | `/v1/submissions/:id` | BROKER | Withdraw (draft/pending only) |
| POST | `/v1/submissions/:id/images` | BROKER | Presigned upload URL |
| DELETE | `/v1/submissions/:id/images/:key` | BROKER | Delete image |
| POST | `/v1/submissions/:id/videos` | BROKER | Presigned upload URL |
| DELETE | `/v1/submissions/:id/videos/:key` | BROKER | Delete video |
| POST | `/v1/submissions/:id/documents` | BROKER | Presigned upload URL |
| DELETE | `/v1/submissions/:id/documents/:key` | BROKER | Delete document |

> ADMIN and SUPER_ADMIN also satisfy BROKER-level checks and can access submission endpoints.

### Admin Lambda

| Method | Endpoint | Auth | Notes |
|---|---|---|---|
| GET | `/v1/admin/submissions` | ADMIN | All submissions across all brokers |
| GET | `/v1/admin/submissions/:id` | ADMIN | Any submission by ID |
| POST | `/v1/admin/submissions/:id/approve` | ADMIN | Approve → creates live property |
| POST | `/v1/admin/submissions/:id/reject` | ADMIN | Reject with mandatory notes |
| GET | `/v1/admin/enquiries` | ADMIN | All enquiries, filterable by status/property |
| GET | `/v1/admin/audit-log` | ADMIN | Audit trail for a given entity |
| GET | `/v1/admin/stats` | ADMIN | Dashboard counts |
| GET | `/v1/feature-flags` | ADMIN | List all feature flags |
| GET | `/v1/feature-flags/:name` | None | Read single flag (frontend reads on boot) |
| PUT | `/v1/feature-flags/:name` | SUPER_ADMIN | Toggle flag on/off |

---

## Table of Contents

1. [General](#general)
2. [Authentication](#authentication)
3. [Properties](#properties)
4. [Metadata](#metadata)
5. [Users](#users)
6. [Enquiries](#enquiries)
7. [Submissions](#submissions)
8. [Admin — Submissions](#admin--submissions)
9. [Admin — Enquiries](#admin--enquiries)
10. [Admin — Stats](#admin--stats)
11. [Admin — Audit Log](#admin--audit-log)
12. [Feature Flags](#feature-flags)

---

## General

### Response envelope

All responses use a standard envelope:

```json
{
  "success": true,
  "data": { ... },
  "meta": {
    "total_count": null,
    "next_page_token": "base64token"
  }
}
```

List endpoints return `data` as an array. `next_page_token` is `null` when there are no more pages.

### Error responses

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "Property 'abc123' not found."
  }
}
```

| HTTP Status | Code | Meaning |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Invalid input |
| 401 | `UNAUTHORIZED` | Missing or invalid JWT |
| 403 | `FORBIDDEN` | Insufficient role |
| 404 | `NOT_FOUND` | Resource not found |
| 409 | `CONFLICT` | Resource already exists |
| 500 | `INTERNAL_ERROR` | Unhandled server error |

### Pagination

Pass `page_token` (from a previous response's `next_page_token`) to get the next page. Pass `limit` (default: 20, max: 100) to control page size.

---

## Authentication

Most write operations and all user-specific reads require a valid Cognito JWT in the `Authorization` header:

```
Authorization: Bearer <id_token>
```

The JWT is obtained from AWS Cognito after login. AWS Amplify handles token refresh automatically in the frontend.

---

## Properties

### GET /v1/health

Health check. No auth required.

**Response:**
```json
{ "success": true, "data": { "status": "ok" } }
```

---

### GET /v1/properties

List active properties with optional filters. No auth required.

**Query parameters:**

| Parameter | Type | Description |
|---|---|---|
| `state` | string | State code (e.g. `MH`, `DL`) |
| `city` | string | City slug (e.g. `mumbai`, `new-delhi`) |
| `type` | string | `residential` \| `commercial` \| `industrial` \| `land` \| `vehicle` \| `other` |
| `bank` | string | Bank slug (e.g. `state-bank-of-india`) |
| `min_price` | number | Minimum reserve price (₹) |
| `max_price` | number | Maximum reserve price (₹) |
| `auction_mode` | string | `physical` \| `online` \| `sarfaesi` |
| `sort_by` | string | `auction_date` (default) \| `price_asc` \| `price_desc` \| `newest` |
| `limit` | number | Page size (default: 20, max: 100) |
| `page_token` | string | Pagination cursor |

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "property_id": "01J...",
      "title": "3BHK Flat at Andheri West",
      "status": "active",
      "property_type": "residential",
      "sub_type": "flat",
      "bank_name": "State Bank of India",
      "bank_slug": "state-bank-of-india",
      "reserve_price": 8500000,
      "emd_amount": 850000,
      "auction_date": "2026-05-15",
      "auction_time": "11:00",
      "auction_mode": "online",
      "auction_platform_url": "https://ibapi.in",
      "address": "Flat 402, XYZ Heights, Andheri West",
      "city": "Mumbai",
      "city_slug": "mumbai",
      "state": "Maharashtra",
      "state_code": "MH",
      "pincode": "400053",
      "area_sqft": 950,
      "images": ["https://cdn.example.com/images/01J.../photo1.jpg"],
      "view_count": 47,
      "created_at": "2026-04-01T10:00:00+00:00",
      "updated_at": "2026-04-01T10:00:00+00:00"
    }
  ],
  "meta": {
    "total_count": null,
    "next_page_token": "eyJQSyI6..."
  }
}
```

---

### GET /v1/properties/:property_id

Get a single property by ID. Increments `view_count`. No auth required.

**Response:** Single property object (same shape as list item, with all fields including `documents`, `videos`, `description`).

---

### POST /v1/properties

Create a property. **ADMIN or SUPER_ADMIN only.**

**Request body:** All `PropertyBase` fields (see [Data Model](DATA_MODEL.md#entity-property)).

**Response:** `{ "property_id": "01J..." }`

---

### PUT /v1/properties/:property_id

Update a property. **ADMIN or SUPER_ADMIN only.**

**Request body:** Any subset of updatable fields (PATCH semantics — only provided fields are changed):

```json
{
  "title": "Updated Title",
  "reserve_price": 9000000,
  "auction_date": "2026-06-01"
}
```

---

### PATCH /v1/properties/:property_id/status

Change property status. **ADMIN or SUPER_ADMIN only.**

```json
{ "status": "archived" }
```

Valid statuses: `draft`, `active`, `archived`, `expired`

---

### DELETE /v1/properties/:property_id

Delete a property permanently. **SUPER_ADMIN only.**

---

### POST /v1/properties/:property_id/images

Request a presigned S3 upload URL for an image. **ADMIN or SUPER_ADMIN only.**

```json
{
  "filename": "front-view.jpg",
  "content_type": "image/jpeg"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "upload_url": "https://s3.amazonaws.com/...",
    "object_key": "images/01J.../front-view.jpg",
    "expires_in": 900
  }
}
```

PUT the file to `upload_url`. The CDN URL is stored in the property record automatically.

---

### DELETE /v1/properties/:property_id/images/:image_key

Delete an image. `image_key` is base64-encoded S3 key. **ADMIN or SUPER_ADMIN only.**

---

### POST /v1/properties/:property_id/videos

Request presigned URL for a video upload. **ADMIN or SUPER_ADMIN only.**

Same request/response shape as images. `expires_in` is 1800 seconds (30 min) for large video files.

---

### DELETE /v1/properties/:property_id/videos/:video_key

Delete a video. **ADMIN or SUPER_ADMIN only.**

---

### POST /v1/properties/:property_id/documents

Request presigned URL for a document upload. **ADMIN or SUPER_ADMIN only.**

```json
{
  "filename": "auction-notice.pdf",
  "content_type": "application/pdf",
  "doc_type": "auction_notice",
  "doc_name": "Auction Notice"
}
```

---

### DELETE /v1/properties/:property_id/documents/:doc_key

Delete a document. **ADMIN or SUPER_ADMIN only.**

---

## Metadata

### GET /v1/meta/banks

List all banks that have properties listed. No auth required.

**Response:** `{ "data": [{ "name": "State Bank of India", "slug": "state-bank-of-india" }] }`

---

### GET /v1/meta/cities

List all cities that have active properties, optionally filtered by state. No auth required.

**Query parameters:** `state` (state code)

---

### GET /v1/meta/property-types

List all property type values. No auth required.

---

## Users

### GET /v1/users/me

Get the current user's profile. **Auth required.**

**Response:**
```json
{
  "data": {
    "user_id": "abc-123",
    "email": "user@example.com",
    "full_name": "Rahul Sharma",
    "phone": "+919876543210",
    "role": "RETAIL_BUYER",
    "city": "Mumbai",
    "state": "Maharashtra",
    "is_active": true,
    "created_at": "2026-01-01T00:00:00+00:00"
  }
}
```

---

### PUT /v1/users/me

Update the current user's profile. **Auth required.**

```json
{
  "full_name": "Rahul Sharma",
  "phone": "+919876543210",
  "city": "Pune",
  "state": "Maharashtra"
}
```

---

### GET /v1/users/me/saved-properties

List saved properties. **Auth required.** Returns enriched property data (not just metadata).

**Query parameters:** `limit`, `page_token`

---

### POST /v1/users/me/saved-properties

Save a property. **Auth required.**

```json
{ "property_id": "01J..." }
```

---

### DELETE /v1/users/me/saved-properties/:property_id

Remove a saved property. **Auth required.**

---

### GET /v1/users/me/enquiries

List the current user's enquiries. **Auth required.**

**Query parameters:** `limit`, `page_token`

---

### GET /v1/users/me/alerts

List the current user's search alerts. **Auth required.**

---

### POST /v1/users/me/alerts

Create a search alert. **Auth required.**

```json
{
  "name": "Mumbai Residential Auctions",
  "filters": {
    "state_code": "MH",
    "city_slug": "mumbai",
    "property_type": "residential",
    "max_price": 10000000
  },
  "is_active": true,
  "frequency": "instant"
}
```

---

### PUT /v1/users/me/alerts/:alert_id

Update a search alert. **Auth required.** Same body as create (all fields optional).

---

### DELETE /v1/users/me/alerts/:alert_id

Delete a search alert. **Auth required.**

---

### GET /v1/users

List all users. **ADMIN or SUPER_ADMIN only.**

**Query parameters:** `role`, `limit`, `page_token`

---

### GET /v1/users/:user_id

Get a user by ID. **ADMIN or SUPER_ADMIN only.**

---

### PATCH /v1/users/:user_id/role

Change a user's role. **SUPER_ADMIN only.**

```json
{ "role": "BROKER" }
```

---

### PATCH /v1/users/:user_id/status

Enable or disable a user. **ADMIN or SUPER_ADMIN only.**

```json
{ "is_active": false }
```

---

## Enquiries

### POST /v1/enquiries

Create an enquiry on a property. **Auth required.**

```json
{
  "property_id": "01J...",
  "message": "I am interested in this property. Could you share more details about the auction process?"
}
```

---

### GET /v1/enquiries/:enquiry_id

Get an enquiry. **Auth required.** Users can only access their own enquiries; admins can access any.

---

### PATCH /v1/enquiries/:enquiry_id/status

Update enquiry status. **ADMIN or SUPER_ADMIN only.**

```json
{
  "status": "responded",
  "admin_notes": "Thank you for your interest. The auction will be held at the IBAPI platform."
}
```

Valid statuses: `new`, `read`, `responded`, `closed`

---

## Submissions

All submission endpoints require **BROKER, ADMIN, or SUPER_ADMIN** role, and brokers can only access their own submissions.

### POST /v1/submissions

Create a property submission. Requires `broker_submissions_enabled` feature flag to be on.

**Request body:** All `PropertyBase` fields (same as creating a property).

**Response:** `{ "submission_id": "01J...", "status": "pending" }`

---

### GET /v1/submissions

List the current broker's submissions. **Auth required (BROKER+).**

**Query parameters:** `status` (`pending`, `approved`, `rejected`, `draft`), `limit`, `page_token`

---

### GET /v1/submissions/:submission_id

Get a submission. Brokers can only get their own. **Auth required.**

---

### PUT /v1/submissions/:submission_id

Update a submission. Only allowed while status is `pending`. **Auth required.**

Same body as create — all fields can be updated.

---

### DELETE /v1/submissions/:submission_id

Withdraw a submission. Only allowed while status is `draft` or `pending`. **Auth required.**

---

### POST /v1/submissions/:submission_id/images

Request presigned S3 upload URL for a submission image. **Auth required (BROKER+).**

Same request/response as property image upload.

---

### DELETE /v1/submissions/:submission_id/images/:image_key

Delete a submission image. **Auth required (BROKER+).**

---

### POST /v1/submissions/:submission_id/videos

Request presigned URL for submission video. **Auth required (BROKER+).**

---

### DELETE /v1/submissions/:submission_id/videos/:video_key

Delete a submission video. **Auth required (BROKER+).**

---

### POST /v1/submissions/:submission_id/documents

Request presigned URL for submission document. **Auth required (BROKER+).**

---

### DELETE /v1/submissions/:submission_id/documents/:doc_key

Delete a submission document. **Auth required (BROKER+).**

---

## Admin — Submissions

### GET /v1/admin/submissions

List all broker submissions. **ADMIN or SUPER_ADMIN only.**

**Query parameters:** `status` (default: `pending`), `limit`, `page_token`

---

### GET /v1/admin/submissions/:submission_id

Get a submission (any broker's). **ADMIN or SUPER_ADMIN only.**

---

### POST /v1/admin/submissions/:submission_id/approve

Approve a submission. Creates a live Property record. **ADMIN or SUPER_ADMIN only.**

**Request body:** `{}` or `{ "admin_notes": "Approved — looks good." }`

**Response:**
```json
{
  "data": {
    "submission_id": "01J...",
    "property_id": "01J..."
  }
}
```

Side effects:
- Creates `PROPERTY#{property_id}` / `METADATA` in DynamoDB with status `active`
- Updates submission status to `approved` with `linked_property_id`
- Sends approval email to broker via SES
- Writes audit log entry

---

### POST /v1/admin/submissions/:submission_id/reject

Reject a submission. **ADMIN or SUPER_ADMIN only.**

```json
{ "admin_notes": "Missing auction notice PDF. Please resubmit with the required document." }
```

`admin_notes` is required for rejection.

Side effects:
- Updates submission status to `rejected`
- Sends rejection email to broker with `admin_notes`
- Writes audit log entry

---

## Admin — Enquiries

### GET /v1/admin/enquiries

List enquiries. **ADMIN or SUPER_ADMIN only.**

**Query parameters:** `status` (default: `new`), `property_id` (filter by property), `limit`, `page_token`

Results are enriched with user contact info (name, email, phone).

---

## Admin — Stats

### GET /v1/admin/stats

Dashboard statistics. **ADMIN or SUPER_ADMIN only.**

**Response:**
```json
{
  "data": {
    "total_active_properties": 142,
    "total_pending_submissions": 8,
    "total_new_enquiries": 23,
    "total_users": 1047
  }
}
```

Stats are computed live on each request (no caching). `total_users` comes from Cognito `list_users`.

---

## Admin — Audit Log

### GET /v1/admin/audit-log

Retrieve audit log entries for an entity. **ADMIN or SUPER_ADMIN only.**

**Query parameters:** `entity_type` (required), `entity_id` (required), `limit`, `page_token`

**Example:** `GET /v1/admin/audit-log?entity_type=SUBMISSION&entity_id=01J...`

**Response:**
```json
{
  "data": [
    {
      "log_id": "01J...",
      "actor_user_id": "cognito-sub-xyz",
      "action": "APPROVE_SUBMISSION",
      "entity_type_ref": "SUBMISSION",
      "entity_id": "01J...",
      "created_at": "2026-04-11T10:30:00+00:00"
    }
  ]
}
```

---

## Feature Flags

### GET /v1/feature-flags/:flag_name

Get the current value of a feature flag. **No auth required.**

**Response:**
```json
{
  "data": {
    "flag_name": "broker_submissions_enabled",
    "is_enabled": true
  }
}
```

---

### GET /v1/feature-flags

List all feature flags. **ADMIN or SUPER_ADMIN only.**

---

### PUT /v1/feature-flags/:flag_name

Update a feature flag. **SUPER_ADMIN only.**

```json
{ "is_enabled": false }
```

**Response:**
```json
{
  "data": {
    "flag_name": "broker_submissions_enabled",
    "is_enabled": false,
    "updated_at": "2026-04-11T12:00:00+00:00"
  }
}
```

Changes take effect within 60 seconds (in-memory cache TTL).
