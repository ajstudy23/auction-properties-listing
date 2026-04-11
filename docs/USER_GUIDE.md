# User Guide

Functional documentation covering roles, workflows, and features of AuctionProperties.in.

---

## Table of Contents

1. [User Roles](#user-roles)
2. [Registration and Login](#registration-and-login)
3. [Browsing Properties](#browsing-properties)
4. [Property Details](#property-details)
5. [Saving Properties](#saving-properties)
6. [Making an Enquiry](#making-an-enquiry)
7. [Search Alerts](#search-alerts)
8. [Broker: Submitting a Property](#broker-submitting-a-property)
9. [Admin: Reviewing Submissions](#admin-reviewing-submissions)
10. [Admin: Managing Properties](#admin-managing-properties)
11. [Admin: Managing Users](#admin-managing-users)
12. [Admin: Feature Flags](#admin-feature-flags)
13. [Feature Flags Reference](#feature-flags-reference)

---

## User Roles

There are five roles in the system. When signing up, users select Buyer, Broker, or Investor. Admin roles are assigned manually after registration.

| Role | Description | Access |
|---|---|---|
| `RETAIL_BUYER` | Default role for new signups | Browse, save, enquire, create alerts |
| `INVESTOR` | Experienced buyers needing advanced tools | All Buyer access + portfolio view |
| `BROKER` | Licensed property agents | All Buyer access + submit properties for listing |
| `ADMIN` | Platform staff | Manage properties, review submissions, handle enquiries, manage users |
| `SUPER_ADMIN` | Platform owner | All Admin access + delete properties, change user roles, toggle feature flags |

Roles follow a precedence hierarchy — if a user belongs to multiple Cognito groups, the highest-precedence role applies.

---

## Registration and Login

### Registration

1. Go to `/auth/register`
2. Enter your name, email, password, and select your role (Buyer, Broker, or Investor)
3. Verify your email via the confirmation code sent by Cognito
4. Your account is created with the chosen role

> Registration can be disabled by admins using the `user_registration_open` feature flag.

### Login methods

**Email + password** — standard login at `/auth/login`

**Phone OTP** — enter your Indian mobile number (+91XXXXXXXXXX), receive a 6-digit SMS OTP

**Google OAuth** — sign in with Google (requires `google_login_enabled` flag to be on)

### Post-login redirect

After login, users are redirected based on their role:
- ADMIN / SUPER_ADMIN → `/admin`
- BROKER → `/broker/submissions`
- All others → `/dashboard` (or the page they were trying to access)

---

## Browsing Properties

The main listing page is at `/properties`.

### Filters

| Filter | Options |
|---|---|
| State | Any Indian state |
| City | Cities within the selected state |
| Property Type | Residential, Commercial, Industrial, Land, Vehicle, Other |
| Lender (Bank) | All banks that have listed properties |
| Price Range | Min and max reserve price |
| Auction Mode | Physical, Online, SARFAESI |

### Sorting

- Auction Date (default — soonest first)
- Reserve Price (low to high / high to low)
- Newest Listed

Filters and sort options persist in the URL query string, so pages are shareable.

### Pagination

Results are paginated (20 per page by default). A "Load more" button fetches the next page using a cursor-based token.

---

## Property Details

Each property page at `/properties/:state/:city/:slug` or `/properties/:id` shows:

- Full title, description, and property type
- Reserve price and EMD (Earnest Money Deposit) amount
- Auction date, time, and mode (physical/online/SARFAESI)
- Link to auction platform (if online)
- Address, city, state, pincode
- Lender name, branch, and contact person
- Property specifications (area, floor, age, possession status)
- DRT/SARFAESI case reference
- Image gallery with lightbox navigation
- Downloadable documents (auction notice, possession certificate, etc.)
- Videos (walkthrough, etc.)
- Enquiry form

---

## Saving Properties

Logged-in users can save any property by clicking the bookmark icon on the listing card or detail page.

Saved properties are accessible at `/saved`. The list shows full property details with the date each was saved.

To remove a saved property, click the bookmark icon again or remove it from the saved list.

---

## Making an Enquiry

On any property detail page, logged-in users can submit an enquiry via the enquiry form.

- **Message:** 10–2,000 characters
- Enquiry is sent to the admin team for follow-up
- Users can view their own enquiries at `/enquiries`
- Admins respond through the admin panel; the response is visible in the user's enquiry history

---

## Search Alerts

Users can create saved searches that notify them when matching new properties are listed.

Accessible at `/alerts`.

### Alert filters

| Field | Description |
|---|---|
| Name | Label for the alert (e.g. "Mumbai Commercial Auctions") |
| State | Filter by state |
| City | Filter by city |
| Property Type | Filter by type |
| Min / Max Price | Reserve price range |
| Bank | Filter by specific lender |
| Auction Mode | Physical, Online, or SARFAESI |
| Frequency | Instant, Daily, or Weekly digest |

> Alert matching and notification delivery is a Phase 2 feature. Alerts can be created and saved but delivery is not yet active.

---

## Broker: Submitting a Property

Brokers access the submission form at `/broker/submit`.

### Step 1 — Property details

Fill in the property form:

| Section | Fields |
|---|---|
| Basic Info | Title, Property Type, Sub-type, Description |
| Auction | Reserve Price, EMD, Auction Date, Auction Time, Auction Mode, Platform URL |
| Lender | Bank Name, Branch Name, Branch Address, Contact Person, Contact Phone, DRT/Case Ref |
| Location | Address, Pincode, City, State |
| Specifications | Area (sq ft), Floor, Property Age, Possession Status |

All required fields are marked. The form validates client-side before submission.

### Step 2 — Media upload

After the property details are saved, an upload section appears:

- **Images** — JPG/PNG/WebP, max 10 MB each. Typical: 3–8 photos of the property.
- **Videos** — MP4/MOV, max 200 MB. Optional walkthrough or location video.
- **Documents** — PDF only, max 20 MB. Upload auction notice, possession certificate, or other supporting docs. Each document requires a type label.

Files upload directly to S3 from your browser (no intermediary server).

### Step 3 — Submission

Once submitted, the property enters the admin review queue with status **Pending**.

You can track submissions at `/broker/submissions`. Each submission shows:
- Current status (Pending / Approved / Rejected)
- Admin notes (visible on rejection)
- Link to the published property (on approval)

### Editing a submission

While a submission is **Pending**, you can edit it by clicking "Edit" on the submissions list. This opens the form pre-populated with your existing data. You can update any field or add/remove media.

Once approved or rejected, the submission is locked from editing.

---

## Admin: Reviewing Submissions

Accessible at `/admin/submissions`.

### Queue view

Submissions are grouped by status: Pending (default), Approved, Rejected.

Each submission card shows:
- Property title and basic details (bank, city, reserve price, auction date)
- Status badge
- Photo and document count
- Date submitted

### Reviewing details

Click "Details" to expand a submission card and see:

- Full image gallery (click any image to open in lightbox)
- Video links
- Documents list with type labels
- Complete property details across all fields
- Bank contact information

### Approving a submission

1. Review the full submission details
2. Optionally add a note in the notes field
3. Click "Approve"

On approval:
- A new Property record is created with status **Active** and immediately searchable
- The submission is marked **Approved** with a link to the new property
- The broker receives an email notification

### Rejecting a submission

1. Enter a reason in the notes field (required for rejection)
2. Click "Reject"

On rejection:
- The submission is marked **Rejected**
- The broker receives an email notification including the admin notes
- The notes are visible on the broker's submissions page

---

## Admin: Managing Properties

Accessible at `/admin/properties`.

### Creating a property directly

Admins can create properties without a broker submission via `/admin/properties/new`.

The form is identical to the broker submission form but also supports direct media upload.

### Editing a property

Click "Edit" on any property in the list to update any fields.

### Changing property status

Properties can be set to:
- **Draft** — not visible in search
- **Active** — visible and searchable
- **Archived** — hidden from search (auction date passed)
- **Expired** — explicitly marked by admin

### Deleting a property

SUPER_ADMIN only. Permanently removes the property and all associated GSI entries.

---

## Admin: Managing Users

Accessible at `/admin/users`.

Shows all registered users with their role, email, status, and registration date.

### Changing a user's role

SUPER_ADMIN only. Click on a user and update their role from the dropdown. The change takes effect on their next login (Cognito group is updated immediately).

### Disabling a user

ADMIN and above. Disabled users cannot log in. Their data is preserved.

---

## Admin: Feature Flags

Accessible at `/admin/feature-flags`.

SUPER_ADMIN can toggle platform features on/off without a deployment.

| Flag | Default | Effect |
|---|---|---|
| `user_registration_open` | On | Allow new users to register |
| `broker_submissions_enabled` | On | Allow brokers to submit properties |
| `google_login_enabled` | On | Show Google sign-in option on login page |
| `alerts_enabled` | On | Show search alerts feature to users |
| `map_view_enabled` | Off | Show map view option on property search |

Changes take effect within 60 seconds (flag values are cached for 60 seconds in each Lambda).

---

## Feature Flags Reference

Feature flag state is stored in DynamoDB and cached in-memory for 60 seconds per Lambda instance. The admin UI provides a toggle interface; changes propagate automatically without any deployment.
