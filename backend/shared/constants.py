"""
All string constants, enums, and GSI names used across the codebase.
Import from here — never hardcode these values elsewhere.
"""
import os
from enum import Enum


class _StrEnum(str, Enum):
    """Base class for all string enums.

    Python 3.11+ changed str(StrEnum.VALUE) to return "ClassName.VALUE"
    instead of "value".  Overriding __str__ restores the pre-3.11 behaviour
    so f-strings and comparisons work without needing explicit .value calls.
    """
    def __str__(self) -> str:
        return self.value

# ── AWS Config (read from environment at Lambda cold start) ───────────────────

TABLE_NAME   = os.environ.get("DYNAMODB_TABLE", "auction-properties-dev-table")
MEDIA_BUCKET = os.environ.get("MEDIA_BUCKET", "")
MEDIA_CDN    = os.environ.get("MEDIA_CDN_DOMAIN", "")  # e.g. d1abc.cloudfront.net
FROM_EMAIL   = os.environ.get("SES_FROM_EMAIL", "")
ALERT_EMAIL  = os.environ.get("ALERT_EMAIL", "")
ENV          = os.environ.get("ENV", "dev")
COGNITO_USER_POOL_ID = os.environ.get("COGNITO_USER_POOL_ID", "")

# ── GSI Names ──────────────────────────────────────────────────────────────────

GSI_STATE_CITY        = "GSI1-StateCity"
GSI_BANK              = "GSI2-Bank"
GSI_PROP_TYPE         = "GSI3-PropertyType"
GSI_STATUS            = "GSI4-Status"
GSI_USER_EMAIL        = "GSI5-UserEmail"
GSI_PROPERTY_ENQUIRIES = "GSI6-PropertyEnquiries"
GSI_ENQUIRY_STATUS    = "GSI7-EnquiryStatus"
GSI_SUBMISSION_STATUS = "GSI8-SubmissionStatus"
GSI_ACTIVE_ALERTS     = "GSI9-ActiveAlerts"

# ── Entity Types ───────────────────────────────────────────────────────────────

ENTITY_PROPERTY    = "PROPERTY"
ENTITY_USER        = "USER"
ENTITY_ENQUIRY     = "ENQUIRY"
ENTITY_SAVED       = "SAVED_PROPERTY"
ENTITY_SUBMISSION  = "BROKER_SUBMISSION"
ENTITY_ALERT       = "SEARCH_ALERT"
ENTITY_FLAG        = "FEATURE_FLAG"
ENTITY_AUDIT       = "AUDIT_LOG"


# ── Roles ──────────────────────────────────────────────────────────────────────

class Role(_StrEnum):
    RETAIL_BUYER = "RETAIL_BUYER"
    BROKER       = "BROKER"
    INVESTOR     = "INVESTOR"
    ADMIN        = "ADMIN"
    SUPER_ADMIN  = "SUPER_ADMIN"

# Groups in Cognito precedence order (highest first)
ROLE_PRECEDENCE = [
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.BROKER,
    Role.INVESTOR,
    Role.RETAIL_BUYER,
]


# ── Property Statuses ──────────────────────────────────────────────────────────

class PropertyStatus(_StrEnum):
    DRAFT    = "draft"
    PENDING  = "pending"    # broker submission awaiting admin review
    ACTIVE   = "active"
    ARCHIVED = "archived"   # auction date passed, hidden from search
    EXPIRED  = "expired"    # explicitly marked expired by admin


# ── Property Types ─────────────────────────────────────────────────────────────

class PropertyType(_StrEnum):
    RESIDENTIAL  = "residential"
    COMMERCIAL   = "commercial"
    INDUSTRIAL   = "industrial"
    LAND         = "land"
    VEHICLE      = "vehicle"
    OTHER        = "other"


# ── Asset Sub-types ────────────────────────────────────────────────────────────

class AssetSubType(_StrEnum):
    # Residential
    FLAT              = "flat"
    VILLA             = "villa"
    HOUSE             = "house"
    ROW_HOUSE         = "row_house"
    PENTHOUSE         = "penthouse"
    STUDIO            = "studio"
    DUPLEX            = "duplex"
    BUNGALOW          = "bungalow"
    # Commercial
    OFFICE            = "office"
    SHOP              = "shop"
    HOTEL             = "hotel"
    RESTAURANT        = "restaurant"
    COMMERCIAL_BUILDING = "commercial_building"
    COMMERCIAL_PLOT   = "commercial_plot"
    # Industrial / Warehouse
    WAREHOUSE         = "warehouse"
    FACTORY           = "factory"
    INDUSTRIAL_PLOT   = "industrial_plot"
    INDUSTRIAL_BUILDING = "industrial_building"
    MACHINERY         = "machinery"
    # Land
    AGRICULTURAL_LAND = "agricultural_land"
    RESIDENTIAL_PLOT  = "residential_plot"
    FARM_LAND         = "farm_land"
    # Vehicles
    VEHICLE           = "vehicle"
    TRUCK             = "truck"
    TWO_WHEELER       = "two_wheeler"
    COMMERCIAL_VEHICLE = "commercial_vehicle"
    BUS               = "bus"
    HEAVY_MACHINERY   = "heavy_machinery"
    BOAT              = "boat"
    # Catch-all
    OTHER             = "other"


# ── Auction Modes ──────────────────────────────────────────────────────────────

class AuctionMode(_StrEnum):
    PHYSICAL  = "physical"
    ONLINE    = "online"
    SARFAESI  = "sarfaesi"


# ── Enquiry Statuses ───────────────────────────────────────────────────────────

class EnquiryStatus(_StrEnum):
    NEW        = "new"
    READ       = "read"
    RESPONDED  = "responded"
    CLOSED     = "closed"


# ── Submission Statuses ────────────────────────────────────────────────────────

class SubmissionStatus(_StrEnum):
    DRAFT    = "draft"
    PENDING  = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


# ── Feature Flag Names ─────────────────────────────────────────────────────────

class FeatureFlag(_StrEnum):
    BROKER_SUBMISSIONS  = "broker_submissions_enabled"
    USER_REGISTRATION   = "user_registration_open"
    GOOGLE_LOGIN        = "google_login_enabled"
    ALERTS              = "alerts_enabled"
    MAP_VIEW            = "map_view_enabled"


# ── Pagination ─────────────────────────────────────────────────────────────────

DEFAULT_PAGE_SIZE = 20
MAX_PAGE_SIZE     = 100
